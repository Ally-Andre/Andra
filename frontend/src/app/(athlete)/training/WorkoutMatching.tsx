import Link from "next/link";

import{
    getTrainingWeekOverview,
} from "@/lib/training/matching-history";

import type{
    TrainingWeekOverview,
} from "@/lib/training/matching-history";

import type{
    MatchingPlan,
    MatchingActivity,
    MatchStatus,
} from "@/lib/training/matching";

import WorkoutExecutionDetails from "./WorkoutExecutionDetails";

import WorkoutMatchForm from "./WorkoutMatchForm";

import WeeklyReview from "./WeeklyReview";

import styles from "./workout-matching.module.css";


interface WorkoutMatchingProps{
    plan:MatchingPlan;
}


const statusLabels:Record<MatchStatus,string>={
    candidate:"Potential match",
    confirmed:"Completed",
    review:"Needs review",
    awaiting_run:"Awaiting run",
    no_recorded_run:"No recorded run",
    upcoming:"Upcoming",
    rest:"Rest day",
    closed:"Recorded status",
};


const distanceLabels={
    below_target:"Below distance target",
    on_target:"Within distance target",
    above_target:"Above distance target",
};


function formatDistance(metres:number|null){

    if(
        metres===null ||
        !Number.isFinite(metres) ||
        metres<0
    ){

        return "Unavailable";

    }

    return `${(metres/1000).toFixed(1)} km`;
}


function formatDate(date:string){

    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            weekday:"short",
            day:"numeric",
            month:"short",
            timeZone:"UTC",
        }
    ).format(
        new Date(`${date}T00:00:00Z`)
    );
}


function canConfirmActivity(
    activity:MatchingActivity
){

    const distance=activity.distance_m;

    const duration=
        activity.timer_time_seconds??null;


    const validDistance=

        typeof distance==="number" &&

        Number.isFinite(distance) &&

        distance>0;


    const validDuration=

        typeof duration==="number" &&

        Number.isFinite(duration) &&

        duration>0;


    return validDistance||validDuration;
}


export default async function WorkoutMatching({
    plan,
}:WorkoutMatchingProps){

    let overview:TrainingWeekOverview|null=null;

    try{

        overview=await getTrainingWeekOverview(
            plan
        );

    }catch(error){

        console.error(
            "Unable to retrieve training overview:",
            error
        );

    }


    if(!overview){

        return (
            <section className={styles.section}>

                <h2>Training execution</h2>

                <p role="alert">

                    Unable to retrieve your training review.
                    Please try again later.

                </p>

            </section>
        );

    }


    const result=overview.matches;

    const runningWorkouts=
        result.workouts.filter(
            item=>item.workout.workout_type!=="rest"
        );

    const reviewCount=
        runningWorkouts.filter(
            item=>item.status==="review"
        ).length;


    return (
        <section className={styles.section}>

            {/* Weekly training review */}

            <WeeklyReview
                review={overview.review}
            />


            {/* Training execution header */}

            <header className={styles.header}>

                <h2>Training execution</h2>

                <p>

                    Your planned workouts compared with
                    your recorded runs.

                </p>

                {reviewCount>0&&(

                    <p>

                        {reviewCount}

                        {" workout"}

                        {reviewCount===1?"":"s"}

                        {" requiring match confirmation."}

                    </p>

                )}

            </header>


            {/* Planned running workouts */}

            <div className={styles.workouts}>

                {runningWorkouts.map(item=>(

                    <article

                        key={item.workout.id}

                        className={styles.workout}

                    >

                        <div className={styles.workoutHeader}>

                            <div>

                                <span className={styles.date}>

                                    {formatDate(
                                        item.workout.scheduled_date
                                    )}

                                </span>

                                <h3>

                                    {item.workout.title}

                                </h3>

                            </div>


                            <span className={styles.status}>

                                {item.status==="closed"

                                    ?item.workout.status

                                    :statusLabels[item.status]}

                            </span>

                        </div>


                        {/* Distance comparison */}

                        <div className={styles.metrics}>

                            <div>

                                <span>Planned distance</span>

                                <strong>

                                    {formatDistance(
                                        item.workout.planned_distance_m
                                    )}

                                </strong>

                            </div>

                            <div>

                                <span>Recorded distance</span>

                                <strong>

                                    {item.activity

                                        ?formatDistance(
                                            item.activity.distance_m
                                        )

                                        :"—"}

                                </strong>

                            </div>

                        </div>


                        {/* Distance assessment */}

                        {item.distance&&(

                            <p className={styles.assessment}>

                                {distanceLabels[
                                    item.distance.classification
                                ]}

                                {" · "}

                                {Math.round(
                                    item.distance.adherencePercent
                                )}

                                %

                            </p>

                        )}


                        {/* Recorded workout execution */}

                        {item.activity&&(

                            <>

                                <WorkoutExecutionDetails

                                    workout={item.workout}

                                    activity={item.activity}

                                />

                                <Link

                                    href={`/activities/${item.activity.id}`}

                                    className={styles.activityLink}

                                >

                                    View recorded run →

                                </Link>

                            </>

                        )}


                        {/* Confirm a provisional match */}

                        {item.status==="candidate"&&
                            item.activity&&(

                                canConfirmActivity(
                                    item.activity
                                )?(

                                    <WorkoutMatchForm

                                        key={`confirm-${item.activity.id}`}

                                        workoutId={
                                            item.workout.id
                                        }

                                        activityId={
                                            item.activity.id
                                        }

                                        operation="confirm"

                                    />

                                ):(

                                    <p className={styles.note}>

                                        Insufficient recorded
                                        distance or duration
                                        to confirm this run.

                                    </p>

                                )

                            )}


                        {/* Confirmed association without measurements */}

                        {item.status==="confirmed"&&
                            !item.activity&&(

                                <p className={styles.note}>

                                    The confirmed association
                                    is saved, but its recorded
                                    measurements are unavailable
                                    in this training view.

                                </p>

                            )}


                        {/* Undo a confirmed association */}

                        {item.status==="confirmed"&&
                            item.confirmedActivityId&&(

                                <WorkoutMatchForm

                                    key={`undo-${item.confirmedActivityId}`}

                                    workoutId={
                                        item.workout.id
                                    }

                                    activityId={
                                        item.confirmedActivityId
                                    }

                                    operation="undo"

                                />

                            )}


                        {/* Resolve ambiguous matches */}

                        {item.status==="review"&&(

                            <div className={styles.candidates}>

                                <p>

                                    More than one possible
                                    assignment. Select the run
                                    that belongs to this
                                    planned workout.

                                </p>


                                {item.candidates.map(activity=>(

                                    <div

                                        key={activity.id}

                                        className={styles.candidates}

                                    >

                                        <Link

                                            href={`/activities/${activity.id}`}

                                            className={
                                                styles.activityLink
                                            }

                                        >

                                            {activity.name}

                                            {" · "}

                                            {formatDistance(
                                                activity.distance_m
                                            )}

                                        </Link>


                                        {canConfirmActivity(
                                            activity
                                        )?(

                                            <WorkoutMatchForm

                                                key={`confirm-${activity.id}`}

                                                workoutId={
                                                    item.workout.id
                                                }

                                                activityId={
                                                    activity.id
                                                }

                                                operation="confirm"

                                            />

                                        ):(

                                            <p className={styles.note}>

                                                Insufficient recorded
                                                activity measurements.

                                            </p>

                                        )}

                                    </div>

                                ))}

                            </div>

                        )}

                    </article>

                ))}

            </div>


            {/* Activities outside the running schedule */}

            {result.unplannedActivities.length>0&&(

                <div className={styles.unplanned}>

                    <h3>Unplanned running</h3>

                    {result.unplannedActivities.map(item=>(

                        <Link

                            key={item.activity.id}

                            href={`/activities/${item.activity.id}`}

                            className={styles.unplannedRow}

                        >

                            <div>

                                <strong>

                                    {item.activity.name}

                                </strong>

                                <span>

                                    {formatDate(item.date)}

                                    {" · "}

                                    {item.reason==="rest_day"

                                        ?"Rest day"

                                        :"No scheduled workout"}

                                </span>

                            </div>

                            <strong>

                                {formatDistance(
                                    item.activity.distance_m
                                )}

                            </strong>

                        </Link>

                    ))}

                </div>

            )}


            {/* Matching limitations */}

            <p className={styles.note}>

                Confirming a match marks the workout as
                completed. It does not mean all training
                targets were achieved.

            </p>

        </section>
    );
}