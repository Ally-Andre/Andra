import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{
    getTrainingDraft,
} from "@/lib/training/draft-history";

import{
    draftSignature,
    getSavedTrainingPlan,
} from "@/lib/training/saved-plans";

import type{
    TrainingBaseline,
} from "@/lib/training/baseline";

import SaveDraftForm from "./SaveDraftForm";

import PlanActions from "./PlanActions";

import WorkoutMatching from "./WorkoutMatching";

import styles from "./draft-preview.module.css";


interface DraftPreviewProps{
    baseline:TrainingBaseline;
}


function formatDistance(metres:number){
    return `${(metres/1000).toFixed(1)} km`;
}


function formatDate(value:string){

    return new Intl.DateTimeFormat("en-ZA",{

        day:"numeric",

        month:"short",

        timeZone:"UTC",

    }).format(
        new Date(`${value}T00:00:00Z`)
    );

}


function formatDay(value:string){

    return new Intl.DateTimeFormat("en-ZA",{

        weekday:"short",

        timeZone:"UTC",

    }).format(
        new Date(`${value}T00:00:00Z`)
    );

}


// Preserve saved training schedules.

async function loadPlan(
    baseline:TrainingBaseline
){

    try{

        const saved=await getSavedTrainingPlan(
            new Date(baseline.asOf)
        );


        if(saved){

            return{

                kind:"saved" as const,

                plan:saved,

            };

        }


        const result=await getTrainingDraft(
            baseline
        );


        if(result.status==="review_required"){

            return{

                kind:"review" as const,

                reason:result.reason,

            };

        }


        return{

            kind:"preview" as const,

            plan:result.plan,

        };

    }catch(error){

        console.error(
            "Unable to retrieve training plan:",
            error
        );


        return{

            kind:"error" as const,

        };

    }

}


export default async function DraftPreview({
    baseline,
}:DraftPreviewProps){

    const result=await loadPlan(baseline);


    if(result.kind==="error"){

        return(

            <section className={styles.notice}>

                <h2>Training plan unavailable</h2>

                <p>
                    Your training plan could not be
                    retrieved. Please try again later.
                </p>

            </section>

        );

    }


    if(result.kind==="review"){

        return(

            <section className={styles.notice}>

                <div className={styles.noticeHeader}>

                    <AndraIcon
                        name="andre"
                        size={28}
                    />

                    <h2>Your starting point</h2>

                </div>

                <p>{result.reason}</p>

                <nav
                    aria-label="Training review navigation"
                    style={{
                        display:"flex",
                        flexWrap:"wrap",
                        gap:"16px",
                    }}
                >

                    <Link
                        href="/settings"
                        className={styles.textLink}
                    >
                        Review athlete settings →
                    </Link>

                    <Link
                        href="/training/history"
                        className={styles.textLink}
                    >
                        Review training history →
                    </Link>

                </nav>

            </section>

        );

    }


    const{plan}=result;

    const isPreview=result.kind==="preview";

    const isActive=plan.status==="active";


    const runningDays=plan.workouts.filter(
        workout=>workout.workout_type!=="rest"
    ).length;


    const restDays=plan.workouts.filter(
        workout=>workout.workout_type==="rest"
    ).length;


    const totalDistance=plan.workouts.reduce(

        (sum,workout)=>

            sum+(workout.planned_distance_m??0),

        0

    );


    const planLabel=

        isPreview

            ?"Proposed draft"

            :isActive

                ?"Active plan"

                :"Saved draft";


    return(

        <section className={styles.preview}>

            <div className={styles.hero}>

                <div className={styles.heroHeader}>

                    <div>

                        <span className={styles.badge}>
                            {planLabel}
                        </span>

                        <h2>Your training week.</h2>

                        <p>

                            {formatDate(plan.start_date)}

                            {" – "}

                            {formatDate(plan.end_date)}

                        </p>

                    </div>

                    <AndraIcon
                        name="calendar"
                        size={42}
                    />

                </div>


                <div className={styles.primaryMetric}>

                    <strong>
                        {formatDistance(totalDistance)}
                    </strong>

                    <span>
                        {isPreview
                            ?"Proposed weekly distance"
                            :"Planned weekly distance"}
                    </span>

                </div>


                <div className={styles.metrics}>

                    <div>

                        <strong>{runningDays}</strong>

                        <span>Running days</span>

                    </div>

                    <div>

                        <strong>{restDays}</strong>

                        <span>Rest days</span>

                    </div>

                </div>


                <p className={styles.heroNote}>

                    {isPreview

                        ?"Based on your recorded running history. Review the proposed schedule before saving."

                        :isActive

                            ?"Your approved training schedule."

                            :"Your schedule is saved. Approval is still required."}

                </p>

            </div>


            <div className={styles.schedule}>

                <div className={styles.sectionHeader}>

                    <h2>Weekly schedule</h2>

                    <span>
                        {plan.workouts.length} entries
                    </span>

                </div>


                <nav
                    aria-label="Workout guidance"
                    style={{
                        display:"flex",
                        flexWrap:"wrap",
                        gap:"16px",
                        marginBottom:"16px",
                    }}
                >

                    <Link
                        href="/training/guide"
                        className={styles.textLink}
                    >
                        View workout guide →
                    </Link>

                </nav>


                <div className={styles.workoutList}>

                    {plan.workouts.map(workout=>{

                        const isRest=

                            workout.workout_type==="rest";


                        const instruction=

                            isRest

                                ?"No scheduled run"

                                :workout.workout_type==="long"

                                    ?"Comfortable endurance effort"

                                    :workout.workout_type==="recovery"

                                        ?"Relaxed effort"

                                        :workout.workout_type==="easy"

                                            ?"Comfortable effort"

                                            :"Planned workout";


                        return(

                            <div
                                key={workout.scheduled_date}
                                className={`${styles.workoutRow} ${
                                    isRest
                                        ?styles.restRow
                                        :styles.runRow
                                }`}
                            >

                                <div className={styles.day}>

                                    <strong>

                                        {formatDay(
                                            workout.scheduled_date
                                        )}

                                    </strong>

                                    <span>

                                        {formatDate(
                                            workout.scheduled_date
                                        )}

                                    </span>

                                </div>


                                <div className={styles.workoutIcon}>

                                    <AndraIcon
                                        name={
                                            isRest
                                                ?"recovery"
                                                :"running"
                                        }
                                        size={25}
                                    />

                                </div>


                                <div className={styles.workoutInfo}>

                                    <strong>
                                        {workout.title}
                                    </strong>

                                    <span>
                                        {instruction}
                                    </span>

                                </div>


                                <strong className={styles.distance}>

                                    {isRest||

                                        workout.planned_distance_m===null

                                            ?"—"

                                            :formatDistance(
                                                workout.planned_distance_m
                                            )}

                                </strong>

                            </div>

                        );

                    })}

                </div>

            </div>


            {result.kind==="preview"?(
                <SaveDraftForm
                    signature={draftSignature(result.plan)}
                />
            ):(
                <div className={styles.savedNotice}>

                    <AndraIcon
                        name="calendar"
                        size={26}
                    />

                    <div>

                        <strong>

                            {isActive
                                ?"Plan active"
                                :"Your draft is saved"}

                        </strong>

                        <p>

                            {isActive
                                ?"Your approved workouts are available."
                                :"Your workouts are stored securely in Andra."}

                        </p>

                    </div>

                </div>

            )}


            {result.kind==="saved"&&
                result.plan.status==="draft"&&(

                    <PlanActions
                        planId={result.plan.id}
                    />

                )}


            {result.kind==="saved"&&
                result.plan.status==="active"&&(

                    <WorkoutMatching
                        plan={result.plan}
                    />

                )}


            <div className={styles.analysis}>

                <div className={styles.noticeHeader}>

                    <AndraIcon
                        name="andre"
                        size={30}
                    />

                    <h2>Andre&apos;s perspective</h2>

                </div>


                {result.kind==="preview"?(

                    <>

                        <h3>Why this plan?</h3>

                        {result.plan.reasoning
                            .slice(0,2)
                            .map(reason=>(

                                <p key={reason}>
                                    {reason}
                                </p>

                            ))}


                        {result.plan.reasoning.length>2&&(

                            <details className={styles.reasoning}>

                                <summary>
                                    More about this decision
                                </summary>

                                <ul>

                                    {result.plan.reasoning
                                        .slice(2)
                                        .map(reason=>(

                                            <li key={reason}>
                                                {reason}
                                            </li>

                                        ))}

                                </ul>

                            </details>

                        )}

                    </>

                ):(

                    <>

                        <h3>Your approved schedule</h3>

                        <p>
                            Importing new runs will not
                            silently change your saved workouts.
                            Your training history and weekly
                            review will inform future plans.
                        </p>

                    </>

                )}


                <Link
                    href="/andre"
                    className={styles.textLink}
                >
                    Ask Andre about your training →
                </Link>

            </div>

        </section>

    );

}