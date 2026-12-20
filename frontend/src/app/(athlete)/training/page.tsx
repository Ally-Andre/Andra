"use client";

import{ useState } from "react";
import AndraIcon from "@/components/icons/AndraIcon";
import styles from "./training.module.css";

interface WorkoutStep{
    name:string;
    distance:string;
    target:string;
}

interface IntervalResults{
    fastest:number;
    slowest:number;
    actual:number[];
}

interface Workout{
    day:string;
    shortDay:string;
    type:string;
    distance:number;
    target:string;
    colour:string;
    steps:WorkoutStep[];
    results?:IntervalResults;
}

const workouts:Workout[]=[
    {
        day:"Monday",
        shortDay:"Mon",
        type:"Easy run",
        distance:6,
        target:"6:00–6:20/km",
        colour:"var(--colour-periwinkle)",
        steps:[
            {
                name:"Warm-up",
                distance:"1 km",
                target:"Easy effort",
            },
            {
                name:"Easy running",
                distance:"4 km",
                target:"6:00–6:20/km",
            },
            {
                name:"Cool-down",
                distance:"1 km",
                target:"Easy effort",
            },
        ],
    },
    {
        day:"Tuesday",
        shortDay:"Tue",
        type:"Intervals",
        distance:8,
        target:"6 × 800 m",
        colour:"var(--colour-lime)",
        steps:[
            {
                name:"Warm-up",
                distance:"1.2 km",
                target:"Easy effort",
            },
            {
                name:"Intervals",
                distance:"6 × 800 m",
                target:"4:25–4:35/km",
            },
            {
                name:"Recovery jog",
                distance:"5 × 200 m",
                target:"Easy effort between intervals",
            },
            {
                name:"Cool-down",
                distance:"1 km",
                target:"Easy effort",
            },
        ],
        results:{
            fastest:265,
            slowest:275,
            actual:[270,264,278,249,275,271],
        },
    },
    {
        day:"Wednesday",
        shortDay:"Wed",
        type:"Rest day",
        distance:0,
        target:"Recovery",
        colour:"var(--colour-border)",
        steps:[],
    },
    {
        day:"Thursday",
        shortDay:"Thu",
        type:"Tempo run",
        distance:8,
        target:"5:00–5:15/km",
        colour:"var(--colour-periwinkle)",
        steps:[
            {
                name:"Warm-up",
                distance:"2 km",
                target:"Easy effort",
            },
            {
                name:"Tempo running",
                distance:"4 km",
                target:"5:00–5:15/km",
            },
            {
                name:"Cool-down",
                distance:"2 km",
                target:"Easy effort",
            },
        ],
    },
    {
        day:"Friday",
        shortDay:"Fri",
        type:"Rest day",
        distance:0,
        target:"Recovery",
        colour:"var(--colour-border)",
        steps:[],
    },
    {
        day:"Saturday",
        shortDay:"Sat",
        type:"Rest day",
        distance:0,
        target:"Recovery",
        colour:"var(--colour-border)",
        steps:[],
    },
    {
        day:"Sunday",
        shortDay:"Sun",
        type:"Long run",
        distance:12,
        target:"5:50–6:20/km",
        colour:"var(--colour-violet)",
        steps:[
            {
                name:"Aerobic endurance",
                distance:"12 km",
                target:"5:50–6:20/km",
            },
        ],
    },
];

function formatPace(seconds:number){
    const minutes=Math.floor(seconds/60);
    const remainder=seconds%60;

    return `${minutes}:${String(remainder).padStart(2,"0")}`;
}

function getStatus(pace:number,fastest:number,slowest:number){
    if(pace<fastest){
        return "faster";
    }

    if(pace>slowest){
        return "slower";
    }

    return "hit";
}

function PaceResults({results}:{results:IntervalResults}){
    const {fastest,slowest,actual}=results;

    const hit=actual.filter(
        pace=>getStatus(pace,fastest,slowest)==="hit"
    ).length;

    const faster=actual.filter(
        pace=>getStatus(pace,fastest,slowest)==="faster"
    ).length;

    const slower=actual.filter(
        pace=>getStatus(pace,fastest,slowest)==="slower"
    ).length;

    const midpoint=(fastest+slowest)/2;

    const extent=Math.ceil(
        Math.max(
            ...actual.map(pace=>Math.abs(pace-midpoint)),
            slowest-midpoint
        )/5
    )*5+5;

    const minimum=midpoint-extent;
    const maximum=midpoint+extent;

    function getPosition(pace:number){
        return (pace-minimum)/(maximum-minimum)*100;
    }

    const zoneStart=getPosition(fastest);
    const zoneWidth=getPosition(slowest)-zoneStart;

    return (
        <section className={styles.results}>

            <h2>How did it go?</h2>
            <p className={styles.subtitle}>
                Example completed interval session
            </p>

            <div className={styles.resultSummary}>
                <div>
                    <strong className={styles.hit}>{hit}</strong>
                    <span>On target</span>
                </div>

                <div>
                    <strong className={styles.faster}>{faster}</strong>
                    <span>Faster than target</span>
                </div>

                <div>
                    <strong className={styles.slower}>{slower}</strong>
                    <span>Slower than target</span>
                </div>
            </div>

            <h3>Individual intervals</h3>

            <div className={styles.graph}>

                <div className={styles.graphDirection}>
                    <span>Faster</span>
                    <span>Slower</span>
                </div>

                {actual.map((pace,index)=>{
                    const status=getStatus(
                        pace,fastest,slowest
                    );

                    return (
                        <div
                            key={index}
                            className={styles.graphRow}
                        >
                            <span className={styles.intervalNumber}>
                                {index+1}
                            </span>

                            <div
                                className={styles.graphTrack}
                                aria-hidden="true"
                            >
                                <div
                                    className={styles.targetZone}
                                    style={{
                                        left:`${zoneStart}%`,
                                        width:`${zoneWidth}%`,
                                    }}
                                />

                                <div
                                    className={`${styles.paceDot} ${styles[status]}`}
                                    style={{
                                        left:`${getPosition(pace)}%`,
                                    }}
                                />
                            </div>

                            <strong className={styles.actualPace}>
                                {formatPace(pace)}
                            </strong>

                            <span
                                className={`${styles.status} ${styles[status]}`}
                            >
                                {status==="hit"
                                    ?"Hit"
                                    :status==="faster"
                                    ?"Faster"
                                    :"Slower"}
                            </span>
                        </div>
                    );
                })}

            </div>

            <p className={styles.graphLegend}>
                Target zone: {formatPace(fastest)}–{formatPace(slowest)} min/km.
                Green shading indicates your prescribed pace range.
            </p>

            <div className={styles.analysis}>

                <div className={styles.analysisHeader}>
                    <AndraIcon name="andre" size={24}/>
                    <h3>Andre&apos;s analysis</h3>
                </div>

                <p>
                    You hit {hit} of your {actual.length} interval
                    pace targets. Two repetitions were faster
                    than prescribed, particularly the fourth.
                    I&apos;d assess your recovery and effort before
                    increasing your next interval targets.
                </p>

                <small>Example coaching insight</small>

            </div>

        </section>
    );
}

export default function Training(){
    const [selectedDay,setSelectedDay]=useState(6);

    const workout=workouts[selectedDay];

    const weeklyDistance=workouts.reduce(
        (total,workout)=>total+workout.distance,0
    );

    const weeklyRuns=workouts.filter(
        workout=>workout.distance>0
    ).length;

    return (
        <div className={styles.training}>

            <header className={styles.header}>
                <h1>Your training.</h1>
                <p>Half marathon programme · Example data</p>
            </header>

            <section className={styles.programme}>

                <div>
                    <p>Week 4 of 12</p>
                    <h2>Building endurance</h2>
                </div>

                <div
                    className={styles.progressTrack}
                    role="progressbar"
                    aria-label="Programme week"
                    aria-valuemin={0}
                    aria-valuemax={12}
                    aria-valuenow={4}
                >
                    <div
                        className={styles.progressFill}
                        style={{width:`${4/12*100}%`}}
                    />
                </div>

                <div className={styles.weeklyStats}>
                    <div>
                        <strong>{weeklyDistance} km</strong>
                        <span>Planned distance</span>
                    </div>

                    <div>
                        <strong>{weeklyRuns} runs</strong>
                        <span>This week</span>
                    </div>

                    <div>
                        <strong>{7-weeklyRuns}</strong>
                        <span>Rest days</span>
                    </div>
                </div>

            </section>

            <div className={styles.weekSelector}>

                {workouts.map((workout,index)=>(
                    <button
                        key={workout.day}
                        type="button"
                        aria-pressed={selectedDay===index}
                        aria-label={`${workout.day}: ${workout.type}`}
                        className={`${styles.dayButton} ${
                            selectedDay===index?styles.active:""
                        }`}
                        onClick={()=>setSelectedDay(index)}
                    >
                        <span>{workout.shortDay}</span>

                        <span
                            className={styles.dayIndicator}
                            style={{
                                background:selectedDay===index
                                    ?"var(--colour-lime)"
                                    :workout.colour,
                            }}
                        />

                        <strong>
                            {workout.distance>0
                                ?`${workout.distance}k`
                                :"—"}
                        </strong>
                    </button>
                ))}

            </div>

            <div className={styles.trainingGrid}>

                <section className={styles.schedule}>

                    <h2>Your week</h2>

                    {workouts.map((workout,index)=>(
                        <button
                            key={workout.day}
                            type="button"
                            aria-pressed={selectedDay===index}
                            onClick={()=>setSelectedDay(index)}
                            className={`${styles.workoutRow} ${
                                selectedDay===index
                                    ?styles.selectedWorkout
                                    :""
                            }`}
                        >
                            <span className={styles.dayLabel}>
                                {workout.shortDay}
                            </span>

                            <AndraIcon
                                name={workout.distance>0
                                    ?"running"
                                    :"recovery"}
                                size={28}
                            />

                            <div className={styles.workoutInfo}>
                                <strong>{workout.type}</strong>
                                <span>{workout.target}</span>
                            </div>

                            <strong className={styles.distance}>
                                {workout.distance>0
                                    ?`${workout.distance} km`
                                    :"—"}
                            </strong>
                        </button>
                    ))}

                </section>

                <div className={styles.sessionColumn}>

                    <section className={styles.session}>

                        <div className={styles.sessionHeader}>
                            <span>{workout.day}&apos;s session</span>

                            <AndraIcon
                                name={workout.distance>0
                                    ?"running"
                                    :"recovery"}
                                size={40}
                            />
                        </div>

                        <h2>{workout.type}</h2>

                        {workout.distance>0?(
                            <>
                                <div className={styles.sessionMetrics}>
                                    <div>
                                        <strong>{workout.distance} km</strong>
                                        <span>Planned distance</span>
                                    </div>

                                    <div>
                                        <strong>{workout.target}</strong>
                                        <span>Target</span>
                                    </div>
                                </div>

                                <div className={styles.workoutSteps}>

                                    <h3>Workout breakdown</h3>

                                    {workout.steps.map((step,index)=>(
                                        <div
                                            key={index}
                                            className={styles.step}
                                        >
                                            <span className={styles.stepNumber}>
                                                {index+1}
                                            </span>

                                            <div className={styles.stepContent}>
                                                <div className={styles.stepHeading}>
                                                    <strong>{step.name}</strong>
                                                    <strong>{step.distance}</strong>
                                                </div>

                                                <p>{step.target}</p>
                                            </div>
                                        </div>
                                    ))}

                                </div>
                            </>
                        ):(
                            <p className={styles.restMessage}>
                                No running scheduled today.
                                Take some time to recover.
                            </p>
                        )}

                    </section>

                    {workout.results && (
                        <PaceResults results={workout.results}/>
                    )}

                </div>

            </div>

        </div>
    );
}