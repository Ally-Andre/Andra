import AndraIcon from "@/components/icons/AndraIcon";

import type{
    WeeklyTrainingReview,
} from "@/lib/training/weekly-review";

import styles from "./weekly-review.module.css";


interface WeeklyReviewProps{
    review:WeeklyTrainingReview;
}


function formatDistance(metres:number){

    return `${(metres/1000).toFixed(1)} km`;
}


function formatPercentage(value:number|null){

    if(
        value===null ||
        !Number.isFinite(value)
    ){

        return "—";

    }

    return `${Math.round(value)}%`;
}


function formatDate(date:string){

    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            day:"numeric",
            month:"short",
            timeZone:"UTC",
        }
    ).format(
        new Date(`${date}T00:00:00Z`)
    );
}


function getReviewMessage(
    review:WeeklyTrainingReview
){

    if(review.status==="upcoming"){

        return(
            "Your training week has not started yet. "+
            "Recorded runs will appear here as "+
            "your training progresses."
        );

    }


    if(review.recordedRuns===0){

        if(review.status==="closed"){

            return(
                "No running activities were recorded "+
                "for this training week. Review your "+
                "activity history before making "+
                "training adjustments."
            );

        }

        return(
            "No runs have been recorded during this "+
            "training week yet. Your weekly review "+
            "will update as activities are synchronised."
        );

    }


    if(review.requiresReview){

        return(
            "There are unresolved training records "+
            "that need your review before the next "+
            "training plan can be evaluated."
        );

    }


    if(review.status==="in_progress"){

        return(
            "Your training week is still in progress. "+
            "Andra is tracking your recorded running "+
            "and confirmed workout completions."
        );

    }


    return(
        "Your training week has ended. "+
        "Your recorded volume and confirmed "+
        "workout history are available for review."
    );
}


export default function WeeklyReview({
    review,
}:WeeklyReviewProps){

    const largestDistance=Math.max(

        review.plannedDistanceM,

        review.recordedDistanceM,

        1

    );


    const plannedWidth=

        review.plannedDistanceM/

        largestDistance*100;


    const recordedWidth=

        review.recordedDistanceM/

        largestDistance*100;


    const weekLabel=

        review.status==="upcoming"

            ?"Upcoming"

            :review.status==="in_progress"

                ?"In progress"

                :"Week ended";


    const statistics=[

        {
            label:"Recorded runs",
            value:review.recordedRuns,
        },

        {
            label:"Running days",
            value:review.runningDays,
        },

        {
            label:"Longest recorded run",
            value:formatDistance(
                review.longestRunM
            ),
        },

        {
            label:"Confirmed distance",
            value:formatDistance(
                review.confirmedDistanceM
            ),
        },

        {
            label:"Unconfirmed distance",
            value:formatDistance(
                review.unconfirmedDistanceM
            ),
        },

        {
            label:"Unconfirmed runs",
            value:review.unconfirmedRuns,
        },

        {
            label:"Rest-day runs",
            value:review.restDayRuns,
        },

        {
            label:"Skipped workouts",
            value:review.workouts.skipped,
        },

    ];


    return (
        <section className={styles.review}>

            {/* Weekly review header */}

            <header className={styles.header}>

                <div>

                    <h2>Your weekly review</h2>

                    <p>

                        {formatDate(
                            review.startDate
                        )}

                        {" – "}

                        {formatDate(
                            review.endDate
                        )}

                    </p>

                </div>

                <span className={styles.weekStatus}>

                    {weekLabel}

                </span>

            </header>


            {/* Weekly running volume */}

            <div className={styles.volumeCard}>

                <div className={styles.volumeHeader}>

                    <div>

                        <span>Weekly running volume</span>

                        <strong>

                            {formatDistance(
                                review.recordedDistanceM
                            )}

                        </strong>

                    </div>

                    <AndraIcon
                        name="progress"
                        size={36}
                    />

                </div>


                {/* Planned distance */}

                <div className={styles.comparison}>

                    <div className={styles.comparisonLabel}>

                        <span>

                            {review.missingPlannedDistances>0

                                ?"Known planned distance"

                                :"Planned distance"}

                        </span>

                        <strong>

                            {formatDistance(
                                review.plannedDistanceM
                            )}

                        </strong>

                    </div>

                    <div
                        className={styles.track}
                        aria-hidden={true}
                    >

                        <div

                            className={styles.plannedBar}

                            style={{
                                width:`${plannedWidth}%`,
                            }}

                        />

                    </div>

                </div>


                {/* Recorded distance */}

                <div className={styles.comparison}>

                    <div className={styles.comparisonLabel}>

                        <span>

                            {review.missingDistanceRuns>0

                                ?"Known recorded distance"

                                :"Recorded distance"}

                        </span>

                        <strong>

                            {formatDistance(
                                review.recordedDistanceM
                            )}

                        </strong>

                    </div>

                    <div
                        className={styles.track}
                        aria-hidden={true}
                    >

                        <div

                            className={styles.recordedBar}

                            style={{
                                width:`${recordedWidth}%`,
                            }}

                        />

                    </div>

                </div>


                {/* Volume and completion */}

                <div className={styles.adherence}>

                    <div>

                        <strong>

                            {formatPercentage(
                                review.distanceAdherencePercent
                            )}

                        </strong>

                        <span>

                            {review.status==="closed"

                                ?"Weekly volume adherence"

                                :"Weekly distance target"}

                        </span>

                    </div>

                    <div>

                        <strong>

                            {review.workouts.confirmed}

                            /

                            {review.workouts.planned}

                        </strong>

                        <span>Confirmed workouts</span>

                    </div>

                </div>

            </div>


            {/* Weekly statistics */}

            <div className={styles.statistics}>

                <h3>Training statistics</h3>

                <dl className={styles.statList}>

                    {statistics.map(item=>(

                        <div key={item.label}>

                            <dt>

                                {item.label}

                            </dt>

                            <dd>

                                {item.value}

                            </dd>

                        </div>

                    ))}

                </dl>

            </div>


            {/* Outstanding review items */}

            {review.reviewReasons.length>0&&(

                <div className={styles.reviewNotice}>

                    <h3>Items to review</h3>

                    <ul>

                        {review.reviewReasons.map(reason=>(

                            <li key={reason}>

                                {reason}

                            </li>

                        ))}

                    </ul>

                </div>

            )}


            {/* Deterministic review summary */}

            <div className={styles.insight}>

                <div className={styles.insightHeader}>

                    <AndraIcon
                        name="andre"
                        size={22}
                    />

                    <strong>Andre</strong>

                </div>

                <p>

                    {getReviewMessage(review)}

                </p>

            </div>

        </section>
    );
}