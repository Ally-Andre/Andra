"use client";

import{ useState } from "react";
import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{
    predictRaceTime,
} from "@/lib/training/fitness";

import type{
    AutomaticEstimate,
} from "@/lib/training/estimation";

import styles from "./predictions.module.css";


interface RaceGoal{
    id:string;
    race_name:string;
    distance_m:number;
    race_date:string|null;
    target_time_seconds:number|null;
}

interface PredictionsClientProps{
    estimate:AutomaticEstimate;
    goal:RaceGoal|null;
}

const races=[
    {
        name:"5 km",
        distanceM:5000,
    },
    {
        name:"10 km",
        distanceM:10000,
    },
    {
        name:"Half marathon",
        distanceM:21097.5,
    },
    {
        name:"Marathon",
        distanceM:42195,
    },
];


// Formatting helpers

function formatTime(seconds:number|null){
    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<0
    ){
        return "—";
    }

    const rounded=Math.round(seconds);

    const hours=Math.floor(rounded/3600);
    const minutes=Math.floor((rounded%3600)/60);
    const remainder=rounded%60;

    const formattedSeconds=String(
        remainder
    ).padStart(2,"0");

    if(hours>0){
        return `${hours}:${String(minutes).padStart(2,"0")}:${formattedSeconds}`;
    }

    return `${minutes}:${formattedSeconds}`;
}

function formatPace(seconds:number|null){
    if(seconds===null||seconds<=0){
        return "—";
    }

    return `${formatTime(seconds)}/km`;
}

function formatDate(value:string){
    return new Intl.DateTimeFormat("en-GB",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}

function matchesDistance(
    first:number,
    second:number
){
    return Math.abs(first-second)<=second*0.005;
}

function getInitialRace(goal:RaceGoal|null){
    if(!goal){
        return 0;
    }

    const index=races.findIndex(
        race=>matchesDistance(
            goal.distance_m,
            race.distanceM
        )
    );

    return index>=0?index:0;
}


// Predictions page

export default function PredictionsClient({
    estimate,
    goal,
}:PredictionsClientProps){
    const [selectedRace,setSelectedRace]=useState(
        ()=>getInitialRace(goal)
    );

    const hasEstimate=
        estimate.status==="available" &&
        estimate.observedVdot!==null;

    const predictions=races.map(race=>{
        const prediction=
            hasEstimate&&estimate.observedVdot!==null
                ?predictRaceTime(
                    race.distanceM,
                    estimate.observedVdot
                )
                :null;

        return{
            ...race,
            prediction,

            pace:prediction!==null
                ?prediction/(race.distanceM/1000)
                :null,
        };
    });

    const race=predictions[selectedRace];

    const matchingGoal=
        goal!==null &&
        matchesDistance(
            goal.distance_m,
            race.distanceM
        );

    const targetTime=matchingGoal
        ?goal.target_time_seconds
        :null;

    const targetPace=
        targetTime!==null&&goal!==null
            ?targetTime/(goal.distance_m/1000)
            :null;

    const timeDifference=
        race.prediction!==null &&
        targetTime!==null
            ?race.prediction-targetTime
            :null;

    return (
        <div className={styles.predictions}>

            <header className={styles.header}>

                <h1>Chasing your next PB.</h1>

                <p>
                    Automatic performance analysis
                    {" · "}
                    Last 28 days
                </p>

            </header>


            {/* Race distance selector */}

            <div
                className={styles.raceSelector}
                role="group"
                aria-label="Race distance"
            >
                {predictions.map((item,index)=>(
                    <button
                        key={item.name}
                        type="button"
                        aria-pressed={selectedRace===index}
                        className={`${styles.raceButton} ${
                            selectedRace===index
                                ?styles.activeRace
                                :""
                        }`}
                        onClick={()=>setSelectedRace(index)}
                    >
                        {item.name}
                    </button>
                ))}
            </div>


            {/* Current performance estimate */}

            <div className={styles.predictionGrid}>

                <section className={styles.mainPrediction}>

                    <div className={styles.predictionHeader}>

                        <span>
                            {race.name} performance equivalent
                        </span>

                        <AndraIcon
                            name="race-pace"
                            size={42}
                        />

                    </div>

                    <div
                        className={styles.predictedTime}
                        aria-live="polite"
                    >
                        {formatTime(race.prediction)}
                    </div>

                    <p className={styles.predictedPace}>

                        Equivalent pace: {formatPace(race.pace)}

                    </p>

                    <div className={styles.goalComparison}>

                        <div>

                            <span>Observed VDOT</span>

                            <strong>
                                {hasEstimate
                                    ?estimate.observedVdot?.toFixed(1)
                                    :"—"}
                            </strong>

                        </div>

                        <div>

                            <span>Contributing runs</span>

                            <strong>
                                {estimate.evidence.length}
                            </strong>

                        </div>

                    </div>

                    {matchingGoal&&targetTime!==null&&(
                        <div className={styles.goalComparison}>

                            <div>

                                <span>Goal time</span>

                                <strong>
                                    {formatTime(targetTime)}
                                </strong>

                            </div>

                            <div>

                                <span>
                                    {timeDifference===null
                                        ?"Goal difference"
                                        :timeDifference>0
                                            ?"Slower than goal"
                                            :timeDifference<0
                                                ?"Faster than goal"
                                                :"Goal difference"}
                                </span>

                                <strong>
                                    {formatTime(
                                        timeDifference===null
                                            ?null
                                            :Math.abs(timeDifference)
                                    )}
                                </strong>

                            </div>

                        </div>
                    )}

                    <p className={styles.predictionStatus}>
                        {hasEstimate
                            ?"Calculated automatically from recent sustained running efforts."
                            :"Insufficient recent performance evidence."}
                    </p>

                </section>


                {/* Saved race goal */}

                <section className={styles.goal}>

                    <div className={styles.sectionHeader}>

                        <h2>Your target</h2>

                        <AndraIcon
                            name="race-pace"
                            size={30}
                        />

                    </div>

                    {goal?(
                        <>
                            <p className={styles.description}>

                                <strong>
                                    {goal.race_name||"Primary race goal"}
                                </strong>

                                {" · "}

                                {(goal.distance_m/1000).toFixed(2)} km

                                {goal.race_date&&(
                                    <>
                                        {" · "}
                                        {formatDate(goal.race_date)}
                                    </>
                                )}

                            </p>

                            <div className={styles.targetPace}>

                                <span>Target finish time</span>

                                <strong>
                                    {formatTime(
                                        goal.target_time_seconds
                                    )}
                                </strong>

                            </div>

                            {matchingGoal&&targetPace!==null&&(
                                <div className={styles.targetPace}>

                                    <span>Required race pace</span>

                                    <strong>
                                        {formatTime(targetPace)}
                                        <small> /km</small>
                                    </strong>

                                </div>
                            )}

                            {!matchingGoal&&(
                                <p className={styles.description}>

                                    Your saved goal is for a
                                    different race distance.

                                </p>
                            )}

                        </>
                    ):(
                        <p className={styles.description}>

                            Add a race goal in your athlete
                            settings to compare it with your
                            current performance.

                        </p>
                    )}

                    <Link
                        href="/settings"
                        className={styles.raceButton}
                    >
                        {goal?"Edit race goal":"Set a race goal"}
                    </Link>

                </section>

            </div>


            <div className={styles.historyGrid}>

                {/* Automatic performance evidence */}

                <section className={styles.history}>

                    <div className={styles.sectionHeader}>

                        <h2>What your runs tell us.</h2>

                        <AndraIcon
                            name="progress"
                            size={30}
                        />

                    </div>

                    <p className={styles.description}>

                        Andra analyses recent running efforts
                        automatically and selects evidence
                        from independent activities.

                    </p>

                    <div className={styles.targetPace}>

                        <span>Recent runs analysed</span>

                        <strong>
                            {estimate.activitiesAnalysed}
                        </strong>

                    </div>

                    <p className={styles.description}>

                        {estimate.qualifyingActivities}
                        {" "}runs contained qualifying
                        sustained performance evidence.

                    </p>

                    {estimate.evidence.map(evidence=>(
                        <Link
                            key={evidence.activityId}
                            href={`/activities/${evidence.activityId}`}
                            className={styles.predictionRow}
                        >
                            <div>

                                <strong>
                                    {evidence.activityName}
                                </strong>

                                <span>
                                    {formatDate(evidence.startedAt)}
                                    {" · "}
                                    {evidence.durationSeconds/60}
                                    {" min effort"}
                                </span>

                                <span>
                                    {(evidence.distanceM/1000).toFixed(2)}
                                    {" km · "}
                                    {evidence.averageHeartRate!==null
                                        ?`${Math.round(evidence.averageHeartRate)} bpm`
                                        :"Heart rate unavailable"}
                                </span>

                            </div>

                            <strong className={styles.rowTime}>

                                {formatPace(
                                    evidence.paceSecondsPerKm
                                )}

                            </strong>

                        </Link>
                    ))}

                    {estimate.evidence.length===0&&(
                        <p className={styles.description}>

                            No qualifying performance efforts
                            are currently available.

                        </p>
                    )}

                </section>


                {/* All race equivalents */}

                <section className={styles.allPredictions}>

                    <h2>Your race equivalents</h2>

                    {predictions.map((item,index)=>(
                        <button
                            key={item.name}
                            type="button"
                            aria-pressed={selectedRace===index}
                            className={`${styles.predictionRow} ${
                                selectedRace===index
                                    ?styles.selectedPrediction
                                    :""
                            }`}
                            onClick={()=>setSelectedRace(index)}
                        >

                            <div>

                                <strong>{item.name}</strong>

                                <span>
                                    {formatPace(item.pace)}
                                </span>

                            </div>

                            <strong className={styles.rowTime}>
                                {formatTime(item.prediction)}
                            </strong>

                        </button>
                    ))}

                </section>

            </div>


            {/* Andre's performance summary */}

            <section className={styles.analysis}>

                <div className={styles.analysisHeader}>

                    <AndraIcon
                        name="andre"
                        size={32}
                    />

                    <h2>Andre&apos;s perspective</h2>

                </div>

                <h3>

                    {hasEstimate
                        ?"Building a picture of your fitness."
                        :"Every run adds to the picture."}

                </h3>

                {hasEstimate?(
                    <>

                        <p>

                            Your current observed performance
                            estimate is based on sustained
                            efforts from{" "}
                            {estimate.evidence.length}
                            {" "}independent recent runs.

                            These results reflect what you have
                            demonstrated during training rather
                            than your confirmed maximum racing
                            ability.

                        </p>

                        {timeDifference!==null&&targetTime!==null&&(
                            <p>

                                Your current performance
                                equivalent is{" "}

                                {timeDifference===0
                                    ?"equal to your saved goal."
                                    :`${formatTime(Math.abs(timeDifference))} ${
                                        timeDifference>0
                                            ?"slower"
                                            :"faster"
                                    } than your saved goal.`}

                                {" "}This comparison does not
                                account for future training
                                adaptations.

                            </p>
                        )}

                    </>
                ):(
                    <p>

                        There is not yet enough recent sustained
                        running evidence to calculate a reliable
                        observed-performance estimate.

                        Your results will update automatically
                        as more qualifying activities become
                        available.

                    </p>
                )}

                <small>
                    Automated performance analysis
                </small>

            </section>

            <p className={styles.disclaimer}>

                Performance equivalents are theoretical race
                times derived from observed training efforts.
                They are not guaranteed race predictions.
                Heart-rate-based effort adjustment, endurance,
                course conditions and race readiness will be
                incorporated in later versions.

            </p>

        </div>
    );
}