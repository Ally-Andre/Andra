"use client";

import{ useState } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import styles from "./progress.module.css";

const weeks=[
    {
        date:"26 Oct",
        distance:18.2,
        pace:380,
        planned:3,
        completed:2,
    },
    {
        date:"2 Nov",
        distance:22.4,
        pace:374,
        planned:4,
        completed:4,
    },
    {
        date:"9 Nov",
        distance:25.6,
        pace:370,
        planned:4,
        completed:3,
    },
    {
        date:"16 Nov",
        distance:21.8,
        pace:378,
        planned:4,
        completed:4,
    },
    {
        date:"23 Nov",
        distance:28.2,
        pace:365,
        planned:4,
        completed:4,
    },
    {
        date:"30 Nov",
        distance:30.1,
        pace:362,
        planned:4,
        completed:3,
    },
    {
        date:"7 Dec",
        distance:29.2,
        pace:361,
        planned:4,
        completed:4,
    },
    {
        date:"14 Dec",
        distance:32.4,
        pace:358,
        planned:4,
        completed:4,
    },
];

const personalBests=[
    {
        distance:"5 km",
        time:"24:32",
        date:"14 November",
    },
    {
        distance:"10 km",
        time:"51:48",
        date:"28 November",
    },
    {
        distance:"Half marathon",
        time:"1:54:20",
        date:"18 October",
    },
];

function formatPace(seconds:number){
    const minutes=Math.floor(seconds/60);
    const remainder=seconds%60;

    return `${minutes}:${String(remainder).padStart(2,"0")}`;
}

function AerobicGraph(){
    const width=340;
    const height=150;

    const left=38;
    const right=10;
    const top=14;
    const bottom=28;

    const graphWidth=width-left-right;
    const graphHeight=height-top-bottom;

    const minimum=350;
    const maximum=395;

    function getX(index:number){
        return left+
            index/(weeks.length-1)*graphWidth;
    }

    function getY(pace:number){
        return top+
            (pace-minimum)/(maximum-minimum)*graphHeight;
    }

    const points=weeks.map(
        (week,index)=>`${getX(index)},${getY(week.pace)}`
    );

    const line=`M${points.join(" L")}`;

    const area=`${line}
        L${width-right},${top+graphHeight}
        L${left},${top+graphHeight} Z`;

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className={styles.aerobicGraph}
            role="img"
            aria-label="Example aerobic pace improving from 6:20 to 5:58 per kilometre over eight weeks"
        >

            {[350,365,380,395].map(pace=>(
                <g key={pace}>

                    <line
                        x1={left}
                        x2={width-right}
                        y1={getY(pace)}
                        y2={getY(pace)}
                        stroke="var(--colour-border)"
                    />

                    <text
                        x={left-8}
                        y={getY(pace)+4}
                        textAnchor="end"
                        className={styles.axisLabel}
                    >
                        {formatPace(pace)}
                    </text>

                </g>
            ))}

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

            {weeks.map((week,index)=>(
                <circle
                    key={week.date}
                    cx={getX(index)}
                    cy={getY(week.pace)}
                    r={index===weeks.length-1?5:3}
                    fill={index===weeks.length-1
                        ?"var(--colour-violet)"
                        :"var(--colour-periwinkle)"}
                />
            ))}

            <text
                x={left}
                y={height-6}
                className={styles.axisLabel}
            >
                {weeks[0].date}
            </text>

            <text
                x={width-right}
                y={height-6}
                textAnchor="end"
                className={styles.axisLabel}
            >
                {weeks[weeks.length-1].date}
            </text>

        </svg>
    );
}

export default function Progress(){
    const [period,setPeriod]=useState(4);
    const [selectedWeek,setSelectedWeek]=useState<number|null>(null);

    const displayedWeeks=weeks.slice(-period);

    const activeWeek=
        displayedWeeks[selectedWeek??displayedWeeks.length-1]??
        displayedWeeks[displayedWeeks.length-1];

    const totalDistance=displayedWeeks.reduce(
        (total,week)=>total+week.distance,0
    );

    const completedRuns=displayedWeeks.reduce(
        (total,week)=>total+week.completed,0
    );

    const averageDistance=totalDistance/displayedWeeks.length;

    const plannedRuns=weeks.reduce(
        (total,week)=>total+week.planned,0
    );

    const programmeCompleted=weeks.reduce(
        (total,week)=>total+week.completed,0
    );

    const consistency=Math.round(
        programmeCompleted/plannedRuns*100
    );

    const currentPace=weeks[weeks.length-1].pace;

    const paceImprovement=weeks[0].pace-currentPace;

    const maximumDistance=40;

    return (
        <div className={styles.progress}>

            <header className={styles.header}>
                <h1>Look how far you&apos;ve come.</h1>
                <p>Your running journey · Example data</p>
            </header>

            {/* Period selector */}

            <div
                className={styles.periodSelector}
                role="group"
                aria-label="Mileage period"
            >
                {[4,8].map(value=>(
                    <button
                        key={value}
                        type="button"
                        aria-pressed={period===value}
                        className={`${styles.periodButton} ${
                            period===value
                                ?styles.activePeriod
                                :""
                        }`}
                        onClick={()=>{
                            setPeriod(value);
                            setSelectedWeek(null);
                        }}
                    >
                        {value} weeks
                    </button>
                ))}
            </div>

            {/* Running summary */}

            <section className={styles.summary}>

                <div>
                    <strong>
                        {totalDistance.toFixed(1)}
                        <small> km</small>
                    </strong>

                    <span>Total distance</span>
                </div>

                <div>
                    <strong>
                        {averageDistance.toFixed(1)}
                        <small> km</small>
                    </strong>

                    <span>Weekly average</span>
                </div>

                <div>
                    <strong>{completedRuns}</strong>
                    <span>Completed runs</span>
                </div>

            </section>

            {/* Training volume and aerobic progress */}

            <div className={styles.graphGrid}>

                <section className={styles.graphSection}>

                    <div className={styles.sectionHeader}>
                        <h2>Weekly mileage</h2>

                        <AndraIcon
                            name="progress"
                            size={30}
                        />
                    </div>

                    <div className={styles.selectedMetric}>
                        <strong>
                            {activeWeek.distance.toFixed(1)}
                            <small> km</small>
                        </strong>

                        <span>Week of {activeWeek.date}</span>
                    </div>

                    <div className={styles.mileageGraph}>

                        <div
                            className={styles.mileageAxis}
                            aria-hidden={true}
                        >
                            <span>40</span>
                            <span>30</span>
                            <span>20</span>
                            <span>10</span>
                            <span>0</span>
                        </div>

                        <div className={styles.barGraph}>

                            <div
                                className={styles.gridLines}
                                aria-hidden={true}
                            >
                                {[0,1,2,3,4].map(index=>(
                                    <span key={index}/>
                                ))}
                            </div>

                            {displayedWeeks.map((week,index)=>(
                                <button
                                    key={week.date}
                                    type="button"
                                    aria-label={`Week of ${week.date}: ${week.distance} kilometres`}
                                    aria-pressed={activeWeek===week}
                                    className={styles.barColumn}
                                    onClick={()=>setSelectedWeek(index)}
                                >

                                    <div className={styles.barTrack}>

                                        <div
                                            className={`${styles.bar} ${
                                                activeWeek===week
                                                    ?styles.activeBar
                                                    :""
                                            }`}
                                            style={{
                                                height:`${
                                                    week.distance/
                                                    maximumDistance*100
                                                }%`,
                                            }}
                                        />

                                    </div>

                                    <span className={styles.barLabel}>
                                        {week.date}
                                    </span>

                                </button>
                            ))}

                        </div>

                    </div>

                    <p className={styles.description}>
                        Select a week to view its total distance.
                    </p>

                </section>

                {/* Aerobic pace */}

                <section className={styles.graphSection}>

                    <div className={styles.sectionHeader}>

                        <h2>Aerobic pace</h2>

                        <AndraIcon
                            name="running"
                            size={30}
                        />

                    </div>

                    <div className={styles.selectedMetric}>

                        <strong>
                            {formatPace(currentPace)}
                            <small> /km</small>
                        </strong>

                        <span className={styles.improvement}>
                            {paceImprovement} sec/km faster
                        </span>

                    </div>

                    <AerobicGraph/>

                    <p className={styles.description}>
                        Example aerobic pace trend over eight
                        weeks at a comparable effort.
                    </p>

                </section>

            </div>

            <div className={styles.developmentGrid}>

                {/* Training consistency */}

                <section className={styles.consistency}>

                    <div className={styles.consistencyHeader}>

                        <h2>Showing up.</h2>

                        <AndraIcon
                            name="calendar"
                            size={36}
                        />

                    </div>

                    <div className={styles.consistencyValue}>
                        {consistency}%
                    </div>

                    <p>Training sessions completed</p>

                    <div
                        className={styles.consistencyTrack}
                        role="progressbar"
                        aria-label="Completed planned sessions"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={consistency}
                    >
                        <div
                            className={styles.consistencyFill}
                            style={{width:`${consistency}%`}}
                        />
                    </div>

                    <div className={styles.consistencyDetails}>

                        <strong>
                            {programmeCompleted} of {plannedRuns} runs
                        </strong>

                        <span>Last eight weeks</span>

                    </div>

                </section>

                {/* Personal bests */}

                <section className={styles.personalBests}>

                    <div className={styles.sectionHeader}>

                        <h2>Personal bests</h2>

                        <AndraIcon
                            name="race-pace"
                            size={32}
                        />

                    </div>

                    {personalBests.map(best=>(
                        <div
                            key={best.distance}
                            className={styles.bestRow}
                        >

                            <div>
                                <strong>{best.distance}</strong>
                                <span>{best.date}</span>
                            </div>

                            <strong className={styles.bestTime}>
                                {best.time}
                            </strong>

                        </div>
                    ))}

                    <p className={styles.description}>
                        Example verified-distance results
                    </p>

                </section>

            </div>

            <div className={styles.bottomGrid}>

                {/* Andre */}

                <section className={styles.analysis}>

                    <div className={styles.analysisHeader}>

                        <AndraIcon
                            name="andre"
                            size={32}
                        />

                        <h2>Andre&apos;s insight</h2>

                    </div>

                    <h3>Consistency is paying off.</h3>

                    <p>
                        Your example data shows an improvement
                        in aerobic pace alongside consistent
                        training. We&apos;ll consider your effort
                        and recovery before making changes
                        to your training programme.
                    </p>

                    <small>Example coaching insight</small>

                </section>

                <section className={styles.related}>

                    <h2>Explore your performance</h2>

                    <Link
                        href="/activities"
                        className={styles.relatedLink}
                    >
                        <AndraIcon
                            name="running"
                            size={32}
                            colour="var(--colour-violet)"
                        />

                        <div>
                            <strong>Activity history</strong>
                            <span>Explore your individual runs</span>
                        </div>

                        <strong className={styles.arrow}>→</strong>

                    </Link>

                    <Link
                        href="/predictions"
                        className={styles.relatedLink}
                    >
                        <AndraIcon
                            name="race-pace"
                            size={32}
                            colour="var(--colour-violet)"
                        />

                        <div>
                            <strong>Race predictions</strong>
                            <span>Discover your potential race times</span>
                        </div>

                        <strong className={styles.arrow}>→</strong>

                    </Link>

                </section>
            </div>

        </div>
    );
}