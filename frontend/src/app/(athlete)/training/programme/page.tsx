import Link from "next/link";
import{ redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import{ getTrainingBaseline } from "@/lib/training/history";
import{ getSavedTrainingPlan } from "@/lib/training/saved-plans";
import{ getTrainingDraft } from "@/lib/training/draft-history";
import{ buildRaceProgramme } from "@/lib/training/race-programme";
import type{
    ProgrammeResult,
    ProgrammeWeek,
} from "@/lib/training/race-programme";
import styles from "./programme.module.css";

export const dynamic="force-dynamic";

function formatDistance(metres:number){
    return `${(metres/1000).toFixed(1)} km`;
}

function formatDate(value:string|null){
    if(!value){
        return "Not set";
    }
    return new Intl.DateTimeFormat("en-ZA",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"UTC",
    }).format(
        new Date(`${value}T00:00:00Z`)
    );
}

function formatDay(value:string){
    return new Intl.DateTimeFormat("en-ZA",{
        weekday:"long",
        timeZone:"UTC",
    }).format(
        new Date(`${value}T00:00:00Z`)
    );
}

function formatShortDate(value:string){
    return new Intl.DateTimeFormat("en-ZA",{
        day:"numeric",
        month:"short",
        timeZone:"UTC",
    }).format(
        new Date(`${value}T00:00:00Z`)
    );
}

const phaseLabels:Record<
    ProgrammeWeek["phase"],
    string
>={
    starting_week:"Starting week",
    preparation:"Preparation",
    reduced_volume:"Reduced volume",
    race_week:"Race week",
};

const workoutLabels={
    easy:"Easy run",
    long:"Long run",
    recovery:"Recovery run",
    rest:"Rest day",
    race:"Race day",
};

export default async function RaceProgrammePage(){
    const supabase=await createClient();
    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();
    if(authError||!user){
        redirect("/auth/login");
    }

    const{
        data:goal,
        error:goalError,
    }=await supabase
        .from("race_goals")
        .select(`
            id,
            race_name,
            race_date,
            distance_m
        `)
        .eq("user_id",user.id)
        .eq("is_primary",true)
        .maybeSingle();

    if(goalError){
        throw new Error(
            "Unable to retrieve your race goal."
        );
    }

    let result:ProgrammeResult;
    let startingSource="";

    if(!goal||!goal.race_date){
        result={
            status:"review_required",
            reason:
                "Set a primary race goal with a date before generating your programme.",
        };
    }else{
        const now=new Date();
        const saved=await getSavedTrainingPlan(now);
        if(saved){
            startingSource=
                saved.status==="active"
                    ?"Active training plan"
                    :"Saved training draft";
            result=buildRaceProgramme(saved,goal);
        }else{
            const baseline=
                await getTrainingBaseline(now);
            const draft=
                await getTrainingDraft(baseline);
            if(draft.status==="available"){
                startingSource="Proposed training draft";
                result=buildRaceProgramme(
                    draft.plan,
                    goal
                );
            }else{
                result={
                    status:"review_required",
                    reason:draft.reason,
                };
            }
        }
    }

    const weeks=
        result.status==="available"
            ?result.weeks
            :[];

    return (
        <main className={styles.page}>
            <Link
                href="/training"
                className={styles.back}
            >
                ← Back to training
            </Link>
            <header className={styles.header}>
                <h1>Your race programme.</h1>
                <p>
                    Your training calendar from your
                    starting week through race day.
                </p>
            </header>
            {goal&&(
                <section className={styles.hero}>
                    <span className={styles.heroLabel}>
                        Primary race goal
                    </span>
                    <h2>{goal.race_name}</h2>
                    <div className={styles.heroMetrics}>
                        <div>
                            <strong>
                                {formatDistance(goal.distance_m)}
                            </strong>
                            <span>Race distance</span>
                        </div>
                        <div>
                            <strong>
                                {formatDate(goal.race_date)}
                            </strong>
                            <span>Race date</span>
                        </div>
                        {weeks.length>0&&(
                            <div>
                                <strong>{weeks.length}</strong>
                                <span>Calendar weeks</span>
                            </div>
                        )}
                    </div>
                </section>
            )}
            {result.status==="review_required"?(
                <section className={styles.notice}>
                    <h2>Programme requires review</h2>
                    <p>{result.reason}</p>
                    <div className={styles.actions}>
                        <Link
                            href="/settings"
                            className={styles.button}
                        >
                            Athlete settings
                        </Link>
                        <Link
                            href="/training"
                            className={styles.secondaryButton}
                        >
                            Training plan
                        </Link>
                    </div>
                </section>
            ):(
                <>
                    <section className={styles.notice}>
                        <h2>How your programme works</h2>
                        <p>
                            Starting from your {startingSource.toLowerCase()},
                            Andra projects a training schedule
                            through your race date.
                        </p>
                        <p>
                            Future weeks are provisional.
                            Your recorded runs and completed
                            weekly reviews will inform new
                            weekly training drafts.
                        </p>
                        <p>
                            This preview does not modify
                            your saved workouts.
                        </p>
                    </section>
                    <section className={styles.schedule}>
                        <div className={styles.sectionHeader}>
                            <h2>Training calendar</h2>
                            <span>{weeks.length} weeks</span>
                        </div>
                        {weeks.map((week,index)=>(
                            <details
                                key={week.startDate}
                                className={styles.week}
                                open={index===0}
                            >
                                <summary className={styles.weekSummary}>
                                    <div className={styles.weekHeading}>
                                        <strong>Week {index+1}</strong>
                                        <span>
                                            {formatDate(week.startDate)}
                                            {" – "}
                                            {formatShortDate(week.endDate)}
                                        </span>
                                        <span className={styles.phase}>
                                            {phaseLabels[week.phase]}
                                        </span>
                                    </div>
                                    <div className={styles.weekDistance}>
                                        <strong>
                                            {formatDistance(
                                                week.trainingDistanceM
                                            )}
                                        </strong>
                                        <span>Training</span>
                                    </div>
                                </summary>
                                <div className={styles.days}>
                                    {week.days.map(day=>(
                                        <div
                                            key={day.date}
                                            className={[
                                                styles.day,
                                                day.type==="rest"
                                                    ?styles.restDay
                                                    :"",
                                                day.type==="race"
                                                    ?styles.raceDay
                                                    :"",
                                            ].join(" ")}
                                        >
                                            <div className={styles.dayDate}>
                                                <strong>
                                                    {formatDay(day.date)}
                                                </strong>
                                                <span>
                                                    {formatShortDate(day.date)}
                                                </span>
                                            </div>
                                            <div className={styles.workout}>
                                                <strong>
                                                    {workoutLabels[day.type]}
                                                </strong>
                                                <span>
                                                    {day.type==="race"
                                                        ?"Race goal event"
                                                        :index===0
                                                            ?startingSource
                                                            :"Provisional workout"}
                                                </span>
                                            </div>
                                            <strong className={styles.dayDistance}>
                                                {day.type==="rest"
                                                    ?"—"
                                                    :formatDistance(day.distanceM)}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            </details>
                        ))}
                    </section>
                    <p className={styles.disclaimer}>
                        Projected distances are conservative estimates.
                        Race readiness, individualised speed sessions
                        and race-specific volume progression are not
                        yet assessed. Race distance is excluded from
                        weekly training totals.
                    </p>
                </>
            )}
        </main>
    );
}