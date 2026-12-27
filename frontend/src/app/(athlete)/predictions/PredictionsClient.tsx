"use client";

import{ useState } from "react";
import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{ predictRaceTime } from "@/lib/training/fitness";

import type{
    PerformanceContext,
} from "@/lib/training/automatic-history";

import PerformanceEvidence from "./PerformanceEvidence";
import styles from "./predictions.module.css";


interface RaceGoal{
    id:string;
    race_name:string;
    distance_m:number;
    race_date:string|null;
    target_time_seconds:number|null;
}

interface PredictionsClientProps{
    performance:PerformanceContext;
    goal:RaceGoal|null;
}


const races=[
    {name:"5 km",distanceM:5000},
    {name:"10 km",distanceM:10000},
    {name:"Half marathon",distanceM:21097.5},
    {name:"Marathon",distanceM:42195},
];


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

    return hours>0
        ?`${hours}:${String(minutes).padStart(2,"0")}:${formattedSeconds}`
        :`${minutes}:${formattedSeconds}`;
}


function formatPace(seconds:number|null){
    return seconds!==null &&
        Number.isFinite(seconds) &&
        seconds>0
            ?`${formatTime(seconds)}/km`
            :"—";
}


function formatDistance(value:number|null){
    return value!==null && Number.isFinite(value)
        ?`${(value/1000).toFixed(1)} km`
        :"—";
}


function formatDate(value:string){
    const date=new Date(value);

    if(!Number.isFinite(date.getTime())){
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(date);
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


export default function PredictionsClient({
    performance,
    goal,
}:PredictionsClientProps){

    const {
        estimate,
        recentRunCount,
        runsWithDistance,
        recentDistanceM,
        longestRecentRunM,
    }=performance;

    const [selectedRace,setSelectedRace]=useState(
        ()=>getInitialRace(goal)
    );

    const hasEstimate=
        estimate.status==="available" &&
        estimate.observedVdot!==null;

    const predictions=races.map(race=>{

        const prediction=
            hasEstimate &&
            estimate.observedVdot!==null
                ?predictRaceTime(
                    race.distanceM,
                    estimate.observedVdot
                )
                :null;

        return {
            ...race,

            prediction,

            pace:prediction!==null
                ?prediction/(race.distanceM/1000)
                :null,
        };
    });

    const race=predictions[selectedRace];

    const matchingGoal=
        goal && matchesDistance(
            goal.distance_m,
            race.distanceM
        )
            ?goal
            :null;

    const targetTime=
        matchingGoal?.target_time_seconds??null;

    const targetPace=
        targetTime!==null &&
        matchingGoal!==null &&
        matchingGoal.distance_m>0
            ?targetTime/(matchingGoal.distance_m/1000)
            :null;

    const timeDifference=
        race.prediction!==null &&
        targetTime!==null
            ?Math.round(race.prediction-targetTime)
            :null;

    const differenceLabel=
        timeDifference===null
            ?"Difference to goal"
            :timeDifference>0
                ?"Slower than goal"
                :timeDifference<0
                    ?"Faster than goal"
                    :"Difference to goal";

    return (
        <div className={styles.predictions}>

            <header className={styles.header}>

                <h1>Chasing your next PB.</h1>

                <p>
                    Your performance · Last 28 days
                </p>

            </header>


            {/* Race distance selector */}

            <div
                className={styles.raceSelector}
                role="group"
                aria-label="Select race distance"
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


            {/* Main performance card */}

            <section
                className={styles.hero}
                aria-label="Current race performance"
            >

                <div className={styles.heroHeader}>

                    <div>

                        <h2>{race.name}</h2>

                        {matchingGoal&&(
                            <p className={styles.raceMeta}>

                                {matchingGoal.race_name||
                                    "Your race goal"}

                                {matchingGoal.race_date&&(
                                    <>
                                        {" · "}
                                        {formatDate(
                                            matchingGoal.race_date
                                        )}
                                    </>
                                )}

                            </p>
                        )}

                    </div>

                    <AndraIcon
                        name="race-pace"
                        size={42}
                    />

                </div>

                <div
                    className={styles.heroResult}
                    aria-live="polite"
                    aria-atomic={true}
                >

                    <p className={styles.heroLabel}>
                        Observed performance equivalent
                    </p>

                    <strong className={styles.heroTime}>

                        {formatTime(race.prediction)}

                    </strong>

                    <p className={styles.heroPace}>

                        {race.pace!==null
                            ?`${formatPace(race.pace)} equivalent pace`
                            :"More running evidence required"}

                    </p>

                    {targetTime!==null&&(
                        <div className={styles.goalComparison}>

                            <div className={styles.goalMetric}>

                                <span>Your target</span>

                                <strong>
                                    {formatTime(targetTime)}
                                </strong>

                                {targetPace!==null&&(
                                    <small>
                                        {formatPace(targetPace)}
                                    </small>
                                )}

                            </div>

                            <div className={styles.goalMetric}>

                                <span>{differenceLabel}</span>

                                <strong
                                    className={
                                        timeDifference!==null &&
                                        timeDifference>0
                                            ?styles.goalGap
                                            :styles.goalValue
                                    }
                                >
                                    {formatTime(
                                        timeDifference===null
                                            ?null
                                            :Math.abs(
                                                timeDifference
                                            )
                                    )}
                                </strong>

                            </div>

                        </div>
                    )}

                </div>

                <div className={styles.heroFooter}>

                    <p>
                        {race.prediction!==null
                            ?`Based on ${estimate.evidence.length} independent recent running efforts.`
                            :"Not enough recent evidence for an estimate yet."}
                    </p>

                    {matchingGoal&&(
                        <Link href="/settings">
                            Edit goal →
                        </Link>
                    )}

                </div>

            </section>


            {/* Goal for a different distance */}

            {!matchingGoal&&(
                <div className={styles.goalNotice}>

                    <div>

                        <strong>
                            {goal
                                ?goal.race_name||
                                    "Your saved race goal"
                                :"What are you working towards?"}
                        </strong>

                        <p>
                            {goal
                                ?`${formatDistance(goal.distance_m)}${
                                    goal.target_time_seconds!==null
                                        ?` · ${formatTime(
                                            goal.target_time_seconds
                                        )} target`
                                        :""
                                }${
                                    goal.race_date
                                        ?` · ${formatDate(goal.race_date)}`
                                        :""
                                }`
                                :"Set a race goal to compare your progress."}
                        </p>

                    </div>

                    <Link
                        href="/settings"
                        className={styles.textLink}
                    >
                        {goal?"Edit goal":"Set goal"} →
                    </Link>

                </div>
            )}


            {/* Andre's interpretation */}

            <section className={styles.analysis}>

                <div className={styles.analysisHeader}>

                    <AndraIcon
                        name="andre"
                        size={30}
                    />

                    <h2>Andre&apos;s perspective</h2>

                </div>

                <h3>
                    {race.prediction!==null
                        ?"Building towards your next PB."
                        :"Every run counts."}
                </h3>

                {race.prediction!==null?(
                    <>

                        <p>
                            Your recent runs suggest a{" "}
                            <strong>
                                {formatTime(race.prediction)}
                            </strong>
                            {" "}{race.name.toLowerCase()}
                            {" "}performance equivalent.
                        </p>

                        {timeDifference!==null&&(
                            <p>
                                {timeDifference>0
                                    ?`That is ${formatTime(timeDifference)} slower than your target.`
                                    :timeDifference<0
                                        ?`That is ${formatTime(Math.abs(timeDifference))} faster than your target.`
                                        :"That matches your current target."}
                                {" "}
                                This reflects your recent
                                training, not your future
                                race-day potential.
                            </p>
                        )}

                        {timeDifference===null&&(
                            <p>
                                This reflects observed
                                training efforts rather than
                                a confirmed maximum race effort.
                            </p>
                        )}

                    </>
                ):(
                    <p>
                        More independent sustained running
                        efforts are needed before Andra can
                        estimate your performance.
                    </p>
                )}

                {longestRecentRunM!==null&&(
                    <p>
                        Your longest recent run was{" "}
                        <strong>
                            {formatDistance(longestRecentRunM)}
                        </strong>.
                        {" "}
                        {longestRecentRunM<race.distanceM
                            ?"Your recent distance history is shorter than your selected race distance."
                            :"Your recent history includes a run covering your selected race distance."}
                    </p>
                )}

            </section>


            {/* Recent training summary */}

            <section className={styles.trainingSummary}>

                <div className={styles.sectionHeader}>

                    <div>

                        <h2>Recent training</h2>

                        <p>Last 28 days</p>

                    </div>

                    <AndraIcon
                        name="running"
                        size={30}
                    />

                </div>

                <div className={styles.metricsGrid}>

                    <div className={styles.metric}>

                        <strong>
                            {runsWithDistance>0
                                ?formatDistance(recentDistanceM)
                                :"—"}
                        </strong>

                        <span>Total distance</span>

                    </div>

                    <div className={styles.metric}>

                        <strong>{recentRunCount}</strong>

                        <span>Completed runs</span>

                    </div>

                    <div className={styles.metric}>

                        <strong>
                            {formatDistance(longestRecentRunM)}
                        </strong>

                        <span>Longest run</span>

                    </div>

                </div>

                <Link
                    href="/activities"
                    className={styles.textLink}
                >
                    View your runs →
                </Link>

            </section>


            {/* All race equivalents */}

            <section className={styles.allPredictions}>

                <div className={styles.sectionHeader}>

                    <div>

                        <h2>Race equivalents</h2>

                        <p>Based on your current observed performance</p>

                    </div>

                </div>

                <div className={styles.raceList}>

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

                            <div className={styles.rowInfo}>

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

                </div>

                <p className={styles.description}>
                    Longer-distance equivalents do not establish
                    endurance or race readiness.
                </p>

            </section>


            {/* Expandable technical analysis */}

            <PerformanceEvidence
                performance={performance}
            />


            <p className={styles.disclaimer}>
                Performance equivalents are theoretical estimates
                derived from recent running efforts. They do not
                yet account for race readiness, future training
                adaptations, course conditions or heart-rate
                calibration.
            </p>

        </div>
    );
}