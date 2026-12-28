import Link from "next/link";
import{ redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import{
    getRescheduleProposal,
} from "@/lib/training/reschedule-history";
import{
    getSavedTrainingPlan,
} from "@/lib/training/saved-plans";
import{
    confirmReschedule,
} from "./actions";
import styles from "../programme/programme.module.css";

export const dynamic="force-dynamic";

interface ReschedulePageProps{
    searchParams:Promise<{
        result?:string|string[];
    }>;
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

function formatDistance(value:number|null){
    return value===null
        ?"—"
        :`${(value/1000).toFixed(1)} km`;
}

export default async function ReschedulePage({
    searchParams,
}:ReschedulePageProps){
    const supabase=await createClient();

    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        redirect("/auth/login");
    }

    const params=await searchParams;
    const now=new Date();

    const[
        proposal,
        plan,
    ]=await Promise.all([
        getRescheduleProposal(now),
        getSavedTrainingPlan(now),
    ]);

    let events:Array<{
        id:string;
        original_date:string;
        new_date:string;
    }>=[];

    if(plan&&plan.status==="active"){
        const{data,error}=await supabase
            .from("workout_reschedule_events")
            .select(`
                id,
                original_date,
                new_date
            `)
            .eq("user_id",user.id)
            .eq("training_plan_id",plan.id)
            .order("created_at",{ascending:false})
            .limit(20);

        if(error){
            throw new Error(
                "Unable to retrieve rescheduling history."
            );
        }

        events=data??[];
    }

    const resultMessages:Record<string,string>={
        success:
            "Your workout was rescheduled successfully.",
        invalid:
            "The reschedule was not confirmed correctly.",
        changed:
            "Your training data has changed. Review the latest proposal.",
        error:
            "The workout could not be rescheduled. Your original schedule has been retained.",
    };

    const message=
        typeof params.result==="string"
            ?resultMessages[params.result]
            :undefined;

    return(
        <main className={styles.page}>
            <Link
                href="/training"
                className={styles.back}
            >
                ← Back to training
            </Link>

            <header className={styles.header}>
                <h1>Adjust your schedule.</h1>
                <p>
                    Andra looks for suitable alternatives
                    when a planned run has been missed.
                </p>
            </header>

            {message&&(
                <section
                    className={styles.notice}
                    role="status"
                >
                    <p>{message}</p>
                </section>
            )}

            {proposal.status==="available"?(
                <>
                    <section className={styles.hero}>
                        <span className={styles.heroLabel}>
                            Suggested schedule adjustment
                        </span>
                        <h2>{proposal.workout.title}</h2>
                        <div className={styles.heroMetrics}>
                            <div>
                                <strong>
                                    {formatDate(
                                        proposal.workout.scheduled_date
                                    )}
                                </strong>
                                <span>Original date</span>
                            </div>
                            <div>
                                <strong>
                                    {formatDate(
                                        proposal.restDay.scheduled_date
                                    )}
                                </strong>
                                <span>Suggested new date</span>
                            </div>
                            <div>
                                <strong>
                                    {formatDistance(
                                        proposal.workout.planned_distance_m
                                    )}
                                </strong>
                                <span>Workout distance</span>
                            </div>
                        </div>
                    </section>

                    <section className={styles.notice}>
                        <h2>Why this adjustment?</h2>
                        <ul>
                            <li>
                                The original workout has no
                                recorded or confirmed run.
                            </li>
                            <li>
                                The new date is one of your
                                preferred running days.
                            </li>
                            <li>
                                The proposal avoids consecutive
                                scheduled running days.
                            </li>
                            <li>
                                Weekly training distance
                                remains unchanged.
                            </li>
                            <li>
                                The original workout instructions
                                will move with the workout.
                            </li>
                        </ul>
                    </section>

                    <section className={styles.notice}>
                        <h2>Confirm the adjustment</h2>
                        <form action={confirmReschedule}>
                            <input
                                type="hidden"
                                name="planId"
                                value={proposal.planId}
                            />
                            <input
                                type="hidden"
                                name="workoutId"
                                value={proposal.workout.id}
                            />
                            <input
                                type="hidden"
                                name="restDayId"
                                value={proposal.restDay.id}
                            />
                            <input
                                type="hidden"
                                name="originalDate"
                                value={proposal.workout.scheduled_date}
                            />
                            <input
                                type="hidden"
                                name="newDate"
                                value={proposal.restDay.scheduled_date}
                            />

                            <label
                                style={{
                                    display:"flex",
                                    alignItems:"flex-start",
                                    gap:"12px",
                                    lineHeight:1.7,
                                }}
                            >
                                <input
                                    type="checkbox"
                                    name="acknowledged"
                                    value="yes"
                                    required
                                />
                                <span>
                                    I have synchronised my recent
                                    activities, reviewed this move,
                                    and want to update my
                                    approved training schedule.
                                </span>
                            </label>

                            <div className={styles.actions}>
                                <button
                                    type="submit"
                                    className={styles.button}
                                    style={{
                                        border:0,
                                        cursor:"pointer",
                                    }}
                                >
                                    Reschedule workout
                                </button>
                                <Link
                                    href="/training"
                                    className={styles.secondaryButton}
                                >
                                    Keep existing schedule
                                </Link>
                            </div>
                        </form>
                    </section>
                </>
            ):(
                <section className={styles.notice}>
                    <h2>No adjustment required</h2>
                    <p>{proposal.reason}</p>
                    <Link
                        href="/training"
                        className={styles.button}
                    >
                        View current schedule
                    </Link>
                </section>
            )}

            {events.length>0&&(
                <section className={styles.schedule}>
                    <div className={styles.sectionHeader}>
                        <h2>Previous adjustments</h2>
                    </div>
                    {events.map(event=>(
                        <div
                            key={event.id}
                            className={styles.notice}
                        >
                            <p>
                                {formatDate(event.original_date)}
                                {" → "}
                                {formatDate(event.new_date)}
                            </p>
                        </div>
                    ))}
                </section>
            )}

            <p className={styles.disclaimer}>
                Adjustments are based on the activities
                already imported into Andra. Synchronise
                recent Garmin activities before approving
                a change.
            </p>
        </main>
    );
}