import Link from "next/link";
import{ redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import{
    getTrainingBaseline,
} from "@/lib/training/history";
import{
    getSavedTrainingPlan,
} from "@/lib/training/saved-plans";
import{
    getTrainingDraft,
} from "@/lib/training/draft-history";
import{
    analyseActivityIntensity,
} from "@/lib/training/intensity";
import{
    getAutomaticPerformanceContext,
} from "@/lib/training/automatic-history";
import{
    buildWorkoutGuidance,
} from "@/lib/training/workout-guidance";
import type{
    GuidanceRun,
} from "@/lib/training/workout-guidance";
import styles from "../programme/programme.module.css";

export const dynamic="force-dynamic";

type SupabaseClient=Awaited<
    ReturnType<typeof createClient>
>;

interface GuideStep{
    step_order:number;
    title:string;
    distance_m:number|null;
    duration_seconds:number|null;
    instructions:string|null;
    fastest_pace_seconds_per_km:number|null;
    slowest_pace_seconds_per_km:number|null;
}

interface GuideWorkout{
    scheduled_date:string;
    workout_type:string;
    title:string;
    description:string|null;
    planned_distance_m:number|null;
    steps:GuideStep[];
}

function formatDistance(metres:number|null){
    if(metres===null){
        return "—";
    }
    return `${(metres/1000).toFixed(1)} km`;
}

function formatDate(value:string){
    return new Intl.DateTimeFormat("en-ZA",{
        weekday:"long",
        day:"numeric",
        month:"short",
        timeZone:"UTC",
    }).format(
        new Date(`${value}T00:00:00Z`)
    );
}

function formatPace(seconds:number){
    const total=Math.round(seconds);
    const minutes=Math.floor(total/60);
    const remainder=total%60;
    return `${minutes}:${String(remainder).padStart(2,"0")}/km`;
}

// Load recent recorded intensity evidence.
async function loadGuidanceRuns(
    supabase:SupabaseClient,
    userId:string,
    now:Date
){
    const start=new Date(
        now.getTime()-28*86400000
    );
    const runs:GuidanceRun[]=[];
    let containsDemo=false;
    let offset=0;
    const pageSize=500;

    while(true){
        const{data,error}=await supabase
            .from("activities")
            .select(`
                id,
                source,
                started_at,
                distance_m,
                timer_time_seconds,
                average_heart_rate_bpm,
                source_metadata
            `)
            .eq("user_id",userId)
            .eq("sport","running")
            .gte(
                "started_at",
                start.toISOString()
            )
            .lte(
                "started_at",
                now.toISOString()
            )
            .order("started_at",{ascending:false})
            .order("id",{ascending:true})
            .range(
                offset,
                offset+pageSize-1
            );

        if(error){
            throw new Error(
                `Unable to load workout guidance evidence: ${error.message}`
            );
        }

        const page=data??[];

        for(const activity of page){
            if(activity.source==="demo"){
                containsDemo=true;
                continue;
            }

            const intensity=
                analyseActivityIntensity(
                    activity
                );

            runs.push({
                activityId:activity.id,
                startedAt:activity.started_at,
                distanceM:activity.distance_m,
                timerSeconds:
                    activity.timer_time_seconds,
                zoneStatus:intensity.status,
                zoneClassification:
                    intensity.classification,
                zoneCoverage:
                    intensity.zoneCoverage,
            });
        }

        if(page.length<pageSize){
            break;
        }
        offset+=page.length;
    }

    return {
        runs,
        containsDemo,
    };
}

// Load actual persisted workout steps or the
// proposed draft's workout steps.
async function loadWorkouts(
    supabase:SupabaseClient,
    userId:string,
    now:Date,
    baseline:Awaited<
        ReturnType<typeof getTrainingBaseline>
    >
){
    const saved=await getSavedTrainingPlan(now);

    if(saved){
        const ids=saved.workouts.map(
            workout=>workout.id
        );

        const{data,error}=await supabase
            .from("workout_steps")
            .select(`
                planned_workout_id,
                step_order,
                title,
                distance_m,
                duration_seconds,
                instructions,
                fastest_pace_seconds_per_km,
                slowest_pace_seconds_per_km
            `)
            .eq("user_id",userId)
            .in("planned_workout_id",ids)
            .order("step_order",{ascending:true});

        if(error){
            throw new Error(
                `Unable to retrieve workout steps: ${error.message}`
            );
        }

        const workouts:GuideWorkout[]=
            saved.workouts.map(workout=>({
                ...workout,
                steps:(data??[]).filter(
                    step=>
                        step.planned_workout_id===
                        workout.id
                ),
            }));

        return {
            workouts,
            label:saved.status==="active"
                ?"Active training week"
                :"Saved training draft",
            reason:null,
        };
    }

    const draft=await getTrainingDraft(
        baseline
    );

    if(draft.status==="available"){
        return {
            workouts:draft.plan.workouts,
            label:"Proposed training draft",
            reason:null,
        };
    }

    return {
        workouts:[] as GuideWorkout[],
        label:"Training requires review",
        reason:draft.reason,
    };
}

export default async function WorkoutGuidePage(){
    const supabase=await createClient();

    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        redirect("/auth/login");
    }

    const now=new Date();

    const[
        baseline,
        evidence,
    ]=await Promise.all([
        getTrainingBaseline(now),
        loadGuidanceRuns(
            supabase,
            user.id,
            now
        ),
    ]);

    const[
        schedule,
        performance,
    ]=await Promise.all([
        loadWorkouts(
            supabase,
            user.id,
            now,
            baseline
        ),
        evidence.containsDemo
            ?Promise.resolve(null)
            :getAutomaticPerformanceContext(
                supabase,
                user.id,
                now
            ).catch(error=>{
                console.error(
                    "Unable to retrieve workout performance context:",
                    error
                );
                return null;
            }),
    ]);

    const guidance=buildWorkoutGuidance({
        runs:evidence.runs,
        activeWeeks:baseline.activeWeeks,
        historyQuality:baseline.historyQuality,
        observedEstimateAvailable:
            performance?.estimate.status==="available",
        calibrationAvailable:
            performance?.calibration.status==="available",
    },now);

    return (
        <main className={styles.page}>
            <Link
                href="/training"
                className={styles.back}
            >
                ← Back to training
            </Link>

            <header className={styles.header}>
                <h1>Your workout guide.</h1>
                <p>
                    How to approach your scheduled
                    running workouts using your
                    available training evidence.
                </p>
            </header>

            <section className={styles.hero}>
                <span className={styles.heroLabel}>
                    Running evidence
                </span>
                <h2>
                    {guidance.paceReference
                        ?"Recorded pace reference"
                        :"Effort-based training"}
                </h2>
                <div className={styles.heroMetrics}>
                    <div>
                        <strong>
                            {guidance.recentRuns}
                        </strong>
                        <span>Recent runs</span>
                    </div>
                    <div>
                        <strong>
                            {guidance.lowZoneRuns}
                        </strong>
                        <span>Low-zone dominant runs</span>
                    </div>
                    <div>
                        <strong>
                            {guidance.paceReference
                                ?formatPace(
                                    guidance.paceReference.median
                                )
                                :"Unavailable"}
                        </strong>
                        <span>Recorded median pace</span>
                    </div>
                </div>
            </section>

            <section className={styles.notice}>
                <h2>Comfortable running</h2>
                {guidance.paceReference?(
                    <>
                        <p>
                            Your qualifying low-zone runs
                            recorded paces between
                            {" "}
                            <strong>
                                {formatPace(
                                    guidance.paceReference.fastest
                                )}
                                {" and "}
                                {formatPace(
                                    guidance.paceReference.slowest
                                )}
                            </strong>.
                        </p>
                        <p>
                            Based on {guidance.paceReference.runs}
                            {" recorded runs. "}
                            This is a historical reference,
                            not a required workout pace.
                        </p>
                    </>
                ):(
                    <p>
                        There is not yet sufficient recent
                        low-zone running evidence to establish
                        an individual pace reference.
                        Your scheduled comfortable runs
                        remain effort-based.
                    </p>
                )}
            </section>

            <section className={styles.notice}>
                <h2>Faster workout assessment</h2>
                {guidance.fasterWorkoutReview==="review_available"?(
                    <p>
                        The initial application criteria for
                        reviewing faster workouts have been met.
                        This does not automatically prescribe
                        tempo or interval sessions.
                    </p>
                ):(
                    <>
                        <p>
                            Additional evidence is required
                            before faster workouts are considered.
                        </p>
                        <ul>
                            {guidance.reasons.map(reason=>(
                                <li key={reason}>
                                    {reason}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {evidence.containsDemo&&(
                    <p>
                        Demo activity data was detected.
                        Performance calibration is excluded
                        from this assessment.
                    </p>
                )}
            </section>

            <section className={styles.schedule}>
                <div className={styles.sectionHeader}>
                    <h2>Your scheduled workouts</h2>
                    <span>{schedule.label}</span>
                </div>

                {schedule.reason&&(
                    <div className={styles.notice}>
                        <p>{schedule.reason}</p>
                        <Link href="/training/history">
                            Review training history →
                        </Link>
                    </div>
                )}

                {schedule.workouts
                    .filter(
                        workout=>workout.workout_type!=="rest"
                    )
                    .map(workout=>(
                        <section
                            key={workout.scheduled_date}
                            className={styles.notice}
                        >
                            <p>
                                {formatDate(
                                    workout.scheduled_date
                                )}
                            </p>
                            <h2>
                                {workout.title}
                                {" · "}
                                {formatDistance(
                                    workout.planned_distance_m
                                )}
                            </h2>
                            {workout.description&&(
                                <p>{workout.description}</p>
                            )}

                            {workout.steps.length>0?(
                                <ol>
                                    {workout.steps.map(step=>(
                                        <li key={step.step_order}>
                                            <strong>
                                                {step.title}
                                            </strong>
                                            {step.distance_m!==null&&(
                                                <p>
                                                    Distance:{" "}
                                                    {formatDistance(
                                                        step.distance_m
                                                    )}
                                                </p>
                                            )}
                                            {step.duration_seconds!==null&&(
                                                <p>
                                                    Duration:{" "}
                                                    {Math.round(
                                                        step.duration_seconds/60
                                                    )}
                                                    {" min"}
                                                </p>
                                            )}
                                            {step.fastest_pace_seconds_per_km!==null&&
                                                step.slowest_pace_seconds_per_km!==null&&(
                                                    <p>
                                                        Saved pace target:{" "}
                                                        {formatPace(
                                                            step.fastest_pace_seconds_per_km
                                                        )}
                                                        {" – "}
                                                        {formatPace(
                                                            step.slowest_pace_seconds_per_km
                                                        )}
                                                    </p>
                                                )}
                                            {step.instructions&&(
                                                <p>
                                                    {step.instructions}
                                                </p>
                                            )}
                                        </li>
                                    ))}
                                </ol>
                            ):(
                                <p>
                                    Detailed workout steps
                                    are not available.
                                </p>
                            )}
                        </section>
                    ))}
            </section>

            <p className={styles.disclaimer}>
                Workout guidance is based on recorded data
                and provisional application heuristics.
                Historical heart-rate zones may have different
                settings. These assessments do not establish
                medical clearance or race readiness.
            </p>
        </main>
    );
}