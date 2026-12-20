"use client";

import{ useState } from "react";
import type{ FormEvent } from "react";
import AndraIcon from "@/components/icons/AndraIcon";
import styles from "./predictions.module.css";

interface Race{
    name:string;
    distance:number;
    prediction:number;
    goal:number;
    history:number[];
}

const races:Race[]=[
    {
        name:"5 km",
        distance:5,
        prediction:1410,
        goal:1350,
        history:[1510,1485,1490,1460,1435,1410],
    },
    {
        name:"10 km",
        distance:10,
        prediction:3000,
        goal:2850,
        history:[3240,3190,3160,3100,3040,3000],
    },
    {
        name:"Half marathon",
        distance:21.0975,
        prediction:6600,
        goal:6300,
        history:[7080,6960,6990,6840,6720,6600],
    },
    {
        name:"Marathon",
        distance:42.195,
        prediction:13800,
        goal:13500,
        history:[14700,14540,14400,14190,14040,13800],
    },
];

function formatTime(seconds:number){
    const rounded=Math.round(seconds);
    const hours=Math.floor(rounded/3600);
    const minutes=Math.floor((rounded%3600)/60);
    const remainder=rounded%60;

    const formattedSeconds=String(remainder).padStart(2,"0");

    if(hours>0){
        return `${hours}:${String(minutes).padStart(2,"0")}:${formattedSeconds}`;
    }

    return `${minutes}:${formattedSeconds}`;
}

function parseTime(value:string){
    if(!/^\d+:\d{2}(:\d{2})?$/.test(value)){
        return null;
    }

    const parts=value.split(":").map(Number);

    if(parts[parts.length-1]>=60){
        return null;
    }

    if(parts.length===3 && parts[1]>=60){
        return null;
    }

    const seconds=parts.reduce(
        (total,part)=>total*60+part,0
    );

    return Number.isFinite(seconds)&&seconds>0
        ?seconds
        :null;
}

interface PredictionGraphProps{
    race:Race;
    goal:number;
}

function PredictionGraph({
    race,
    goal,
}:PredictionGraphProps){
    const width=340;
    const height=170;

    const left=58;
    const right=10;
    const top=15;
    const bottom=28;

    const graphWidth=width-left-right;
    const graphHeight=height-top-bottom;

    const minimum=Math.min(
        ...race.history,goal
    );

    const maximum=Math.max(
        ...race.history,goal
    );

    const range=Math.max(maximum-minimum,1);

    function getX(index:number){
        return left+
            index/(race.history.length-1)*graphWidth;
    }

    function getY(value:number){
        return top+
            (value-minimum)/range*graphHeight;
    }

    const points=race.history.map(
        (value,index)=>`${getX(index)},${getY(value)}`
    );

    const line=`M${points.join(" L")}`;

    const area=`${line}
        L${width-right},${top+graphHeight}
        L${left},${top+graphHeight} Z`;

    const ticks=[
        minimum,
        minimum+range/2,
        maximum,
    ];

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className={styles.predictionGraph}
            role="img"
            aria-label={`${race.name} prediction history from ${formatTime(race.history[0])} to ${formatTime(race.prediction)}. Goal ${formatTime(goal)}`}
        >

            {ticks.map((value,index)=>(
                <g key={index}>

                    <line
                        x1={left}
                        x2={width-right}
                        y1={getY(value)}
                        y2={getY(value)}
                        stroke="var(--colour-border)"
                    />

                    <text
                        x={left-8}
                        y={getY(value)+4}
                        textAnchor="end"
                        className={styles.axisLabel}
                    >
                        {formatTime(value)}
                    </text>

                </g>
            ))}

            {/* Goal time */}

            <line
                x1={left}
                x2={width-right}
                y1={getY(goal)}
                y2={getY(goal)}
                stroke="#798F36"
                strokeWidth={1.5}
                strokeDasharray="5 4"
            />

            {/* Prediction trend */}

            <path
                d={area}
                fill="rgba(140,146,232,0.22)"
            />

            <path
                d={line}
                fill="none"
                stroke="var(--colour-periwinkle)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
            />

            {race.history.map((value,index)=>(
                <circle
                    key={index}
                    cx={getX(index)}
                    cy={getY(value)}
                    r={index===race.history.length-1?5:3}
                    fill={index===race.history.length-1
                        ?"var(--colour-violet)"
                        :"var(--colour-periwinkle)"}
                />
            ))}

            <text
                x={left}
                y={height-6}
                className={styles.axisLabel}
            >
                9 Nov
            </text>

            <text
                x={width-right}
                y={height-6}
                textAnchor="end"
                className={styles.axisLabel}
            >
                14 Dec
            </text>

        </svg>
    );
}

export default function Predictions(){
    const [selectedRace,setSelectedRace]=useState(2);

    const [goals,setGoals]=useState(
        races.map(race=>race.goal)
    );

    const [goalDraft,setGoalDraft]=useState(
        formatTime(races[2].goal)
    );

    const [goalError,setGoalError]=useState("");

    const race=races[selectedRace];
    const goal=goals[selectedRace];

    const predictedPace=race.prediction/race.distance;
    const goalPace=goal/race.distance;

    const timeDifference=race.prediction-goal;

    const improvement=race.history[0]-race.prediction;

    function selectRace(index:number){
        setSelectedRace(index);
        setGoalDraft(formatTime(goals[index]));
        setGoalError("");
    }

    function updateGoal(event:FormEvent<HTMLFormElement>){
        event.preventDefault();

        const seconds=parseTime(goalDraft);

        if(seconds===null){
            setGoalError(
                "Enter a valid time, such as 1:45:00 or 24:30."
            );

            return;
        }

        setGoals(previous=>previous.map(
            (value,index)=>index===selectedRace
                ?seconds
                :value
        ));

        setGoalDraft(formatTime(seconds));
        setGoalError("");
    }

    return (
        <div className={styles.predictions}>

            <header className={styles.header}>
                <h1>Chasing your next PB.</h1>
                <p>Race predictions · Example data</p>
            </header>

            {/* Race distance selector */}

            <div
                className={styles.raceSelector}
                role="group"
                aria-label="Race distance"
            >
                {races.map((item,index)=>(
                    <button
                        key={item.name}
                        type="button"
                        aria-pressed={selectedRace===index}
                        className={`${styles.raceButton} ${
                            selectedRace===index
                                ?styles.activeRace
                                :""
                        }`}
                        onClick={()=>selectRace(index)}
                    >
                        {item.name}
                    </button>
                ))}
            </div>

            <div className={styles.predictionGrid}>

                {/* Current prediction */}

                <section className={styles.mainPrediction}>

                    <div className={styles.predictionHeader}>

                        <span>
                            Current {race.name.toLowerCase()} prediction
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
                        Equivalent pace: {formatTime(predictedPace)}/km
                    </p>

                    <div className={styles.goalComparison}>

                        <div>
                            <span>Goal time</span>
                            <strong>{formatTime(goal)}</strong>
                        </div>

                        <div>
                            <span>
                                {timeDifference>0
                                    ?"Time to improve"
                                    :timeDifference<0
                                    ?"Ahead of goal"
                                    :"Goal difference"}
                            </span>

                            <strong>
                                {formatTime(Math.abs(timeDifference))}
                            </strong>
                        </div>

                    </div>

                    <p className={styles.predictionStatus}>
                        Illustrative prediction · Garmin not connected
                    </p>

                </section>

                {/* Editable goal */}

                <section className={styles.goal}>

                    <div className={styles.sectionHeader}>

                        <h2>Your target</h2>

                        <AndraIcon
                            name="race-pace"
                            size={30}
                        />

                    </div>

                    <p className={styles.description}>
                        Set a finishing time to compare against
                        your current example prediction.
                    </p>

                    <form
                        className={styles.goalForm}
                        onSubmit={updateGoal}
                    >

                        <label htmlFor="goalTime">
                            Target finish time
                        </label>

                        <input
                            id="goalTime"
                            type="text"
                            value={goalDraft}
                            placeholder="1:45:00"
                            aria-invalid={Boolean(goalError)}
                            aria-describedby="goalHint"
                            onChange={event=>{
                                setGoalDraft(event.target.value);
                                setGoalError("");
                            }}
                        />

                        <small id="goalHint">
                            {goalError||"Use h:mm:ss or m:ss"}
                        </small>

                        <button type="submit">
                            Update comparison
                        </button>

                    </form>

                    <div className={styles.targetPace}>

                        <span>Required race pace</span>

                        <strong>
                            {formatTime(goalPace)}
                            <small> /km</small>
                        </strong>

                    </div>

                </section>

            </div>

            <div className={styles.historyGrid}>

                {/* Prediction history */}

                <section className={styles.history}>

                    <div className={styles.sectionHeader}>

                        <h2>Getting closer.</h2>

                        <AndraIcon
                            name="progress"
                            size={30}
                        />

                    </div>

                    <div className={styles.improvement}>

                        <strong>{formatTime(improvement)}</strong>

                        <span>
                            Faster than five weeks ago
                        </span>

                    </div>

                    <PredictionGraph
                        race={race}
                        goal={goal}
                    />

                    <div className={styles.legend}>

                        <div>

                            <span
                                className={styles.legendPrediction}
                            />

                            Prediction history

                        </div>

                        <div>

                            <span
                                className={styles.legendGoal}
                            />

                            Goal time

                        </div>

                    </div>

                </section>

                {/* All race predictions */}

                <section className={styles.allPredictions}>

                    <h2>Your race predictions</h2>

                    {races.map((item,index)=>(
                        <button
                            key={item.name}
                            type="button"
                            aria-pressed={selectedRace===index}
                            className={`${styles.predictionRow} ${
                                selectedRace===index
                                    ?styles.selectedPrediction
                                    :""
                            }`}
                            onClick={()=>selectRace(index)}
                        >

                            <div>

                                <strong>{item.name}</strong>

                                <span>
                                    {formatTime(
                                        item.prediction/item.distance
                                    )}/km
                                </span>

                            </div>

                            <strong className={styles.rowTime}>
                                {formatTime(item.prediction)}
                            </strong>

                        </button>
                    ))}

                </section>

            </div>

            {/* Andre */}

            <section className={styles.analysis}>

                <div className={styles.analysisHeader}>

                    <AndraIcon
                        name="andre"
                        size={32}
                    />

                    <h2>Andre&apos;s perspective</h2>

                </div>

                <h3>
                    {timeDifference>0
                        ?"The goal is still ahead."
                        :"Looking promising."}
                </h3>

                <p>
                    {timeDifference>0?(
                        <>
                            Your current example prediction is
                            {" "}{formatTime(timeDifference)} away
                            from your goal. Once we have sufficient
                            running data, we&apos;ll assess your
                            progress, recovery and remaining
                            training time together.
                        </>
                    ):(
                        <>
                            Your example prediction meets or
                            exceeds your current goal. We&apos;ll
                            need actual running data before deciding
                            whether your target should change.
                        </>
                    )}
                </p>

                <small>Example coaching insight</small>

            </section>

            <p className={styles.disclaimer}>
                Predictions are currently simulated. Actual
                predictions will depend on recent performances,
                training history and available running data.
            </p>

        </div>
    );
}