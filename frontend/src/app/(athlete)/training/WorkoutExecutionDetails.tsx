import{
    analyseWorkoutExecution,
} from "@/lib/training/execution";

import{
    analyseActivityIntensity,
} from "@/lib/training/intensity";

import type{
    MatchingWorkout,
    MatchingActivity,
} from "@/lib/training/matching";

import WorkoutIntensity from "./WorkoutIntensity";

import styles from "./workout-execution.module.css";


interface WorkoutExecutionDetailsProps{
    workout:MatchingWorkout;
    activity:MatchingActivity;
}


function formatDuration(seconds:number|null){

    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<=0
    ){
        return "—";
    }

    const total=Math.round(seconds);

    const hours=Math.floor(total/3600);

    const minutes=Math.floor(
        (total%3600)/60
    );

    const remainder=total%60;

    const formattedSeconds=
        remainder.toString().padStart(2,"0");

    if(hours>0){

        return (
            `${hours}:`+
            `${minutes.toString().padStart(2,"0")}:`+
            formattedSeconds
        );

    }

    return `${minutes}:${formattedSeconds}`;
}


function formatPace(seconds:number|null){

    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<=0
    ){
        return "—";
    }

    return `${formatDuration(seconds)}/km`;
}


function formatHeartRate(value:number|null){

    if(
        value===null ||
        !Number.isFinite(value) ||
        value<=0
    ){
        return "—";
    }

    return `${Math.round(value)} bpm`;
}


const durationLabels={
    below_target:"Below duration target",
    on_target:"Within duration target",
    above_target:"Above duration target",
};


export default function WorkoutExecutionDetails({
    workout,
    activity,
}:WorkoutExecutionDetailsProps){

    // Analyse recorded workout measurements.

    const analysis=analyseWorkoutExecution(
        {
            planned_duration_seconds:
                workout.planned_duration_seconds??null,
        },
        {
            distance_m:
                activity.distance_m,

            timer_time_seconds:
                activity.timer_time_seconds??null,

            moving_time_seconds:
                activity.moving_time_seconds??null,

            elapsed_time_seconds:
                activity.elapsed_time_seconds??null,

            average_heart_rate_bpm:
                activity.average_heart_rate_bpm??null,

            max_heart_rate_bpm:
                activity.max_heart_rate_bpm??null,
        }
    );


    // Analyse recorded heart rate zone distribution
    // using validated execution measurements.

    const intensity=analyseActivityIntensity({

        id:activity.id,

        timer_time_seconds:
            analysis.timerSeconds,

        average_heart_rate_bpm:
            analysis.averageHeartRateBpm,

        source_metadata:
            activity.source_metadata,

    });


    return (
        <div className={styles.execution}>

            {/* Recorded execution metrics */}

            <div className={styles.metrics}>

                <div>
                    <span>Timer duration</span>

                    <strong>
                        {formatDuration(
                            analysis.timerSeconds
                        )}
                    </strong>
                </div>

                <div>
                    <span>Timer pace</span>

                    <strong>
                        {formatPace(
                            analysis.timerPaceSecondsPerKm
                        )}
                    </strong>
                </div>

                <div>
                    <span>Average heart rate</span>

                    <strong>
                        {formatHeartRate(
                            analysis.averageHeartRateBpm
                        )}
                    </strong>
                </div>

            </div>


            {/* Duration adherence */}

            {analysis.duration&&(

                <div className={styles.assessment}>

                    <strong>
                        {durationLabels[
                            analysis.duration.classification
                        ]}
                    </strong>

                    <span>
                        {formatDuration(
                            analysis.duration.plannedSeconds
                        )}
                        {" planned · "}
                        {Math.round(
                            analysis.duration.adherencePercent
                        )}
                        %
                    </span>

                </div>

            )}


            {/* Recorded workout intensity */}

            <WorkoutIntensity
                workoutType={workout.workout_type}
                analysis={intensity}
            />


            {/* Additional running measurements */}

            <details className={styles.details}>

                <summary>
                    More running measurements
                </summary>

                <dl className={styles.measurements}>

                    <div>
                        <dt>Moving time</dt>

                        <dd>
                            {formatDuration(
                                analysis.movingSeconds
                            )}
                        </dd>
                    </div>

                    <div>
                        <dt>Elapsed time</dt>

                        <dd>
                            {formatDuration(
                                analysis.elapsedSeconds
                            )}
                        </dd>
                    </div>

                    <div>
                        <dt>Moving pace</dt>

                        <dd>
                            {formatPace(
                                analysis.movingPaceSecondsPerKm
                            )}
                        </dd>
                    </div>

                    <div>
                        <dt>Elapsed pace</dt>

                        <dd>
                            {formatPace(
                                analysis.elapsedPaceSecondsPerKm
                            )}
                        </dd>
                    </div>

                    <div>
                        <dt>Maximum heart rate</dt>

                        <dd>
                            {formatHeartRate(
                                analysis.maxHeartRateBpm
                            )}
                        </dd>
                    </div>

                </dl>

            </details>


            {/* Measurement quality warnings */}

            {analysis.warnings.length>0&&(

                <div className={styles.warnings}>

                    <strong>Measurement limitations</strong>

                    <ul>

                        {analysis.warnings.map(warning=>(

                            <li key={warning}>
                                {warning}
                            </li>

                        ))}

                    </ul>

                </div>

            )}

        </div>
    );
}