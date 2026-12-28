import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{ getTrainingBaseline } from "@/lib/training/history";

import type{
    TrainingBaseline,
} from "@/lib/training/baseline";

import DraftPreview from "./DraftPreview";

import styles from "./training.module.css";

import historyStyles from "./history/history.module.css";


export const dynamic="force-dynamic";


// Formatting utilities

function formatDistance(metres:number){

    return `${(metres/1000).toFixed(1)} km`;

}


function formatPace(seconds:number|null){

    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<=0
    ){

        return "Not available";

    }

    const total=Math.round(seconds);

    const minutes=Math.floor(total/60);

    const remainder=total%60;

    return `${minutes}:${String(remainder).padStart(2,"0")}/km`;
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


// Retrieve training baseline

async function loadBaseline():Promise<TrainingBaseline|null>{

    try{

        return await getTrainingBaseline();

    }catch(error){

        console.error(
            "Unable to load training baseline:",
            error
        );

        return null;

    }
}


// Training page

export default async function Training(){

    const baseline=await loadBaseline();

    if(!baseline){

        return (
            <div className={styles.training}>

                <header className={styles.header}>

                    <h1>Your training.</h1>

                    <p>

                        Unable to retrieve your running history.
                        Please check that you are logged in.

                    </p>

                </header>

                <Link href="/auth/login">

                    Log in

                </Link>

            </div>
        );

    }


    const historyLabel=

        baseline.historyQuality==="established"

            ?"Established history"

            :baseline.historyQuality==="limited"

                ?"Limited history"

                :"No completed-week history";


    return (
        <div className={styles.training}>

            <header className={styles.header}>

                <h1>Your training.</h1>

                <p>

                    Your schedule and recent running history

                </p>

            </header>


            {/* Training history navigation */}

            <div>

                <Link

                    href="/training/history"

                    className={historyStyles.navigationLink}

                >

                    Previous training weeks →

                </Link>

            </div>


            {/* Current or upcoming training plan */}

            <DraftPreview
                baseline={baseline}
            />


            {/* Training baseline overview */}

            <section className={styles.programme}>

                <div>

                    <p>Current training baseline</p>

                    <h2>Find your starting point.</h2>

                </div>


                <div className={styles.weeklyStats}>

                    <div>

                        <strong>

                            {formatDistance(
                                baseline.averageWeeklyDistanceM
                            )}

                        </strong>

                        <span>Average weekly distance</span>

                    </div>

                    <div>

                        <strong>

                            {baseline.averageWeeklyRuns.toFixed(1)}

                        </strong>

                        <span>Average runs per week</span>

                    </div>

                    <div>

                        <strong>

                            {baseline.averageWeeklyRunningDays.toFixed(1)}

                        </strong>

                        <span>Running days per week</span>

                    </div>

                </div>

            </section>


            <div className={styles.trainingGrid}>

                {/* Completed training weeks */}

                <section className={styles.schedule}>

                    <h2>Recent training history</h2>

                    {baseline.weeks.map(week=>(

                        <div

                            key={week.startDate}

                            className={styles.workoutRow}

                        >

                            <span className={styles.dayLabel}>

                                {formatDate(
                                    week.startDate
                                )}

                            </span>


                            <AndraIcon
                                name="running"
                                size={28}
                            />


                            <div className={styles.workoutInfo}>

                                <strong>

                                    {week.runCount}

                                    {" "}

                                    {week.runCount===1

                                        ?"run"

                                        :"runs"}

                                </strong>

                                <span>

                                    {formatDate(
                                        week.startDate
                                    )}

                                    {" – "}

                                    {formatDate(
                                        week.endDate
                                    )}

                                </span>

                            </div>


                            <strong className={styles.distance}>

                                {formatDistance(
                                    week.distanceM
                                )}

                            </strong>

                        </div>

                    ))}


                    <h2>This week</h2>

                    <div className={styles.workoutRow}>

                        <span className={styles.dayLabel}>

                            Current

                        </span>

                        <AndraIcon
                            name="calendar"
                            size={28}
                        />

                        <div className={styles.workoutInfo}>

                            <strong>

                                {baseline.currentWeek.runCount}

                                {" "}

                                {baseline.currentWeek.runCount===1

                                    ?"run"

                                    :"runs"}

                            </strong>

                            <span>Week in progress</span>

                        </div>

                        <strong className={styles.distance}>

                            {formatDistance(
                                baseline.currentWeek.distanceM
                            )}

                        </strong>

                    </div>

                </section>


                <div className={styles.sessionColumn}>

                    {/* Historical performance */}

                    <section className={styles.session}>

                        <div className={styles.sessionHeader}>

                            <span>Running baseline</span>

                            <AndraIcon
                                name="progress"
                                size={40}
                            />

                        </div>

                        <h2>Your recent performance</h2>


                        <div className={styles.sessionMetrics}>

                            <div>

                                <strong>

                                    {formatDistance(
                                        baseline.longestRunM
                                    )}

                                </strong>

                                <span>Longest run</span>

                            </div>

                            <div>

                                <strong>

                                    {formatPace(
                                        baseline.averagePaceSecondsPerKm
                                    )}

                                </strong>

                                <span>Historical average pace</span>

                            </div>

                        </div>


                        <div className={styles.workoutSteps}>

                            <h3>Training statistics</h3>

                            <div className={styles.step}>

                                <div className={styles.stepContent}>

                                    <div className={styles.stepHeading}>

                                        <strong>Total distance</strong>

                                        <strong>

                                            {formatDistance(
                                                baseline.totalDistanceM
                                            )}

                                        </strong>

                                    </div>

                                </div>

                            </div>


                            <div className={styles.step}>

                                <div className={styles.stepContent}>

                                    <div className={styles.stepHeading}>

                                        <strong>Highest weekly distance</strong>

                                        <strong>

                                            {formatDistance(
                                                baseline.highestWeeklyDistanceM
                                            )}

                                        </strong>

                                    </div>

                                </div>

                            </div>


                            <div className={styles.step}>

                                <div className={styles.stepContent}>

                                    <div className={styles.stepHeading}>

                                        <strong>Completed-week runs</strong>

                                        <strong>

                                            {baseline.totalRuns}

                                        </strong>

                                    </div>

                                </div>

                            </div>


                            <div className={styles.step}>

                                <div className={styles.stepContent}>

                                    <div className={styles.stepHeading}>

                                        <strong>Active weeks</strong>

                                        <strong>

                                            {baseline.activeWeeks}/4

                                        </strong>

                                    </div>

                                </div>

                            </div>


                            <div className={styles.step}>

                                <div className={styles.stepContent}>

                                    <div className={styles.stepHeading}>

                                        <strong>

                                            Most recent recorded run

                                        </strong>

                                        <strong>

                                            {baseline.lastRunDate

                                                ?formatDate(
                                                    baseline.lastRunDate
                                                )

                                                :"Not recorded"}

                                        </strong>

                                    </div>


                                    {baseline.daysSinceLastRun!==null&&(

                                        <p>

                                            {baseline.daysSinceLastRun===0

                                                ?"Today"

                                                :`${baseline.daysSinceLastRun} days ago`}

                                        </p>

                                    )}

                                </div>

                            </div>

                        </div>

                    </section>


                    {/* Training history coverage */}

                    <section className={styles.analysis}>

                        <div className={styles.analysisHeader}>

                            <AndraIcon
                                name="andre"
                                size={24}
                            />

                            <h3>Running history coverage</h3>

                        </div>

                        <p>{historyLabel}</p>

                        <p>

                            {baseline.historyQuality==="established"

                                ?"Your imported running history meets the initial data coverage threshold."

                                :baseline.historyQuality==="limited"

                                    ?"Your recent running history is limited. Additional activity data may improve future estimates."

                                    :"No valid running activities were recorded in the previous four completed weeks."}

                        </p>

                        <small>

                            Recent running history informs the starting
                            workload for newly generated training plans.

                        </small>

                    </section>

                </div>

            </div>

        </div>
    );
}