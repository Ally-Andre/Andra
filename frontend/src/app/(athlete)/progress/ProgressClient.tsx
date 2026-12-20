"use client";

import{ useState } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import type{ Database } from "@/types/database";
import styles from "./progress.module.css";


// Types

type Activity=Pick<
    Database["public"]["Tables"]["activities"]["Row"],
    | "id"
    | "name"
    | "started_at"
    | "distance_m"
    | "timer_time_seconds"
    | "average_heart_rate_bpm"
    | "average_cadence_spm"
>;

interface ProgressClientProps{
    activities:Activity[];
    now:string;
}

interface Week{
    start:number;
    date:string;
    distance:number;
    duration:number;
    completed:number;
    pace:number|null;
    heartRate:number|null;
    cadence:number|null;
}

interface TrendGraphProps{
    weeks:Week[];
    metric:"pace"|"heartRate"|"cadence";
    colour:string;
    reverse?:boolean;
    formatter:(value:number)=>string;
    selectedIndex:number;
}

type Period=4|12|26|"All";

const periods:Period[]=[
    4,
    12,
    26,
    "All",
];

const dayMilliseconds=24*60*60*1000;

const weekMilliseconds=7*dayMilliseconds;

const timezoneOffset=2*60*60*1000;


// Formatting utilities

function formatPace(seconds:number|null){
    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<0
    ){
        return "—";
    }

    const rounded=Math.round(seconds);

    const minutes=Math.floor(rounded/60);

    const remainder=rounded%60;

    return `${minutes}:${String(
        remainder
    ).padStart(2,"0")}`;
}

function formatDuration(seconds:number){
    const minutes=Math.round(seconds/60);

    const hours=Math.floor(minutes/60);

    const remainder=minutes%60;

    return hours>0
        ?`${hours}h ${remainder}m`
        :`${remainder} min`;
}

function formatNumber(value:number|null){
    return value===null
        ?"—"
        :String(Math.round(value));
}

function formatDate(value:number|string){
    return new Intl.DateTimeFormat("en-ZA",{
        day:"numeric",
        month:"short",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}


// Calculate beginning of local calendar week

function getWeekStart(timestamp:number){
    const date=new Date(
        timestamp+timezoneOffset
    );

    const daysSinceMonday=(
        date.getUTCDay()+6
    )%7;

    date.setUTCDate(
        date.getUTCDate()-daysSinceMonday
    );

    date.setUTCHours(0,0,0,0);

    return date.getTime()-timezoneOffset;
}


// Calculate distance-weighted average pace

function calculateAveragePace(
    activities:Activity[]
){
    const valid=activities.filter(
        activity=>
            activity.distance_m!==null &&
            activity.distance_m>0 &&
            activity.timer_time_seconds!==null &&
            activity.timer_time_seconds>0
    );

    const distance=valid.reduce(
        (total,activity)=>total+activity.distance_m!,
        0
    )/1000;

    const duration=valid.reduce(
        (total,activity)=>
            total+activity.timer_time_seconds!,
        0
    );

    return distance>0
        ?duration/distance
        :null;
}


// Calculate duration-weighted sensor averages

function calculateWeightedAverage(
    activities:Activity[],
    field:
        | "average_heart_rate_bpm"
        | "average_cadence_spm"
){
    let weightedTotal=0;

    let totalDuration=0;

    for(const activity of activities){
        const value=activity[field];

        const duration=activity.timer_time_seconds;

        if(
            value===null ||
            value<=0 ||
            duration===null ||
            duration<=0
        ){
            continue;
        }

        weightedTotal+=value*duration;

        totalDuration+=duration;
    }

    return totalDuration>0
        ?weightedTotal/totalDuration
        :null;
}


// Prepare calendar week summaries

function getWeeks(
    activities:Activity[],
    now:string
):Week[]{

    const currentWeekStart=getWeekStart(
        new Date(now).getTime()
    );

    const firstWeekStart=activities.length>0

        ?getWeekStart(
            new Date(
                activities[0].started_at
            ).getTime()
        )

        :currentWeekStart;

    const grouped=new Map<number,Activity[]>();


    // Group activities by calendar week

    for(const activity of activities){

        const start=getWeekStart(
            new Date(activity.started_at).getTime()
        );

        const group=grouped.get(start)??[];

        group.push(activity);

        grouped.set(start,group);
    }


    // Include weeks without recorded runs

    const weeks:Week[]=[];

    for(
        let start=firstWeekStart;
        start<=currentWeekStart;
        start+=weekMilliseconds
    ){

        const runs=grouped.get(start)??[];

        const distance=runs.reduce(
            (total,activity)=>
                total+(activity.distance_m??0),
            0
        )/1000;

        const duration=runs.reduce(
            (total,activity)=>
                total+(activity.timer_time_seconds??0),
            0
        );

        weeks.push({
            start,

            date:formatDate(start),

            distance,

            duration,

            completed:runs.length,

            pace:calculateAveragePace(runs),

            heartRate:calculateWeightedAverage(
                runs,
                "average_heart_rate_bpm"
            ),

            cadence:calculateWeightedAverage(
                runs,
                "average_cadence_spm"
            ),
        });
    }

    return weeks;
}


// Generic weekly trend graph

function TrendGraph({
    weeks,
    metric,
    colour,
    reverse=false,
    formatter,
    selectedIndex,
}:TrendGraphProps){

    const values=weeks.flatMap(week=>{
        const value=week[metric];

        return value===null?[]:[value];
    });

    if(values.length===0){
        return (
            <p className={styles.description}>
                No measurements available for this period.
            </p>
        );
    }

    const width=Math.max(
        340,
        weeks.length*27+54
    );

    const height=150;

    const left=38;
    const right=10;
    const top=14;
    const bottom=28;

    const graphWidth=width-left-right;

    const graphHeight=height-top-bottom;

    const step=metric==="pace"?15:5;

    const minimum=Math.max(
        0,
        Math.floor(
            (Math.min(...values)-step)/step
        )*step
    );

    const maximum=Math.max(
        minimum+step,
        Math.ceil(
            (Math.max(...values)+step)/step
        )*step
    );

    const range=maximum-minimum;


    // Graph coordinates

    function getX(index:number){
        if(weeks.length===1){
            return left+graphWidth/2;
        }

        return left+
            index/(weeks.length-1)*graphWidth;
    }

    function getY(value:number){
        const position=(value-minimum)/range;

        return reverse
            ?top+position*graphHeight
            :top+(1-position)*graphHeight;
    }


    // Separate missing weeks into graph segments

    const segments:string[][]=[];

    let current:string[]=[];

    weeks.forEach((week,index)=>{
        const value=week[metric];

        if(value===null){
            if(current.length>0){
                segments.push(current);

                current=[];
            }

            return;
        }

        current.push(
            `${getX(index)},${getY(value)}`
        );
    });

    if(current.length>0){
        segments.push(current);
    }

    const ticks=[
        minimum,
        minimum+range/2,
        maximum,
    ];


    return (
        <div style={{overflowX:"auto"}}>

            <svg
                viewBox={`0 0 ${width} ${height}`}
                className={styles.aerobicGraph}
                style={{minWidth:width}}
                role="img"
                aria-label={`Weekly ${metric} trend`}
            >

                {ticks.map((tick,index)=>(
                    <g key={index}>

                        <line
                            x1={left}
                            x2={width-right}
                            y1={getY(tick)}
                            y2={getY(tick)}
                            stroke="var(--colour-border)"
                        />

                        <text
                            x={left-8}
                            y={getY(tick)+4}
                            textAnchor="end"
                            className={styles.axisLabel}
                        >
                            {formatter(tick)}
                        </text>

                    </g>
                ))}


                {/* Recorded trend lines */}

                {segments.map((segment,index)=>(
                    <path
                        key={index}
                        d={`M${segment.join(" L")}`}
                        fill="none"
                        stroke={colour}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                    />
                ))}


                {/* Individual weekly measurements */}

                {weeks.map((week,index)=>{

                    const value=week[metric];

                    if(value===null){
                        return null;
                    }

                    return (
                        <circle
                            key={week.start}
                            cx={getX(index)}
                            cy={getY(value)}
                            r={index===selectedIndex?5:3}
                            fill={index===selectedIndex
                                ?"var(--colour-violet)"
                                :colour
                            }
                        >
                            <title>

                                {week.date}: {formatter(value)}

                            </title>

                        </circle>
                    );
                })}


                {/* Timeline */}

                <text
                    x={left}
                    y={height-6}
                    className={styles.axisLabel}
                >
                    {weeks[0].date}
                </text>

                {weeks.length>1 && (
                    <text
                        x={width-right}
                        y={height-6}
                        textAnchor="end"
                        className={styles.axisLabel}
                    >
                        {weeks[weeks.length-1].date}
                    </text>
                )}

            </svg>

        </div>
    );
}


// Progress client component

export default function ProgressClient({
    activities,
    now,
}:ProgressClientProps){

    const [period,setPeriod]=useState<Period>(4);

    const [
        selectedWeek,
        setSelectedWeek,
    ]=useState<number|null>(null);


    // Empty activity state

    if(activities.length===0){
        return (
            <div className={styles.progress}>

                <header className={styles.header}>

                    <h1>
                        Look how far you&apos;ve come.
                    </h1>

                    <p>
                        Import your first run to start
                        tracking your progress.
                    </p>

                </header>

                <Link href="/activities">
                    View activities →
                </Link>

            </div>
        );
    }


    // Select calendar period

    const weeks=getWeeks(activities,now);

    const displayedWeeks=period==="All"
        ?weeks
        :weeks.slice(-period);

    const activeIndex=Math.min(
        selectedWeek??displayedWeeks.length-1,
        displayedWeeks.length-1
    );

    const activeWeek=displayedWeeks[activeIndex];

    const periodActivities=activities.filter(
        activity=>
            new Date(activity.started_at).getTime()>=
            displayedWeeks[0].start
    );


    // Calculate period statistics

    const totalDistance=displayedWeeks.reduce(
        (total,week)=>total+week.distance,
        0
    );

    const totalDuration=displayedWeeks.reduce(
        (total,week)=>total+week.duration,
        0
    );

    const completedRuns=displayedWeeks.reduce(
        (total,week)=>total+week.completed,
        0
    );

    const averageDistance=
        totalDistance/displayedWeeks.length;

    const averagePace=calculateAveragePace(
        periodActivities
    );


    // Recorded running consistency

    const activeWeeks=displayedWeeks.filter(
        week=>week.completed>0
    ).length;

    const consistency=Math.round(
        activeWeeks/displayedWeeks.length*100
    );


    // Recorded highlights

    const longestRun=periodActivities.reduce<Activity|null>(
        (longest,activity)=>{

            if(
                activity.distance_m===null ||
                activity.distance_m<=0
            ){
                return longest;
            }

            if(
                !longest ||
                activity.distance_m>
                (longest.distance_m??0)
            ){
                return activity;
            }

            return longest;
        },
        null
    );

    const highestMileage=Math.max(
        ...displayedWeeks.map(week=>week.distance),
        0
    );


    // Mileage graph scaling

    const maximumDistance=Math.max(
        4,
        Math.ceil(highestMileage/4)*4
    );

    const mileageTicks=[
        maximumDistance,
        maximumDistance*0.75,
        maximumDistance*0.5,
        maximumDistance*0.25,
        0,
    ];


    return (
        <div className={styles.progress}>


            {/* Header */}

            <header className={styles.header}>

                <h1>
                    Look how far you&apos;ve come.
                </h1>

                <p>

                    Your running journey · {activities.length}
                    {" recorded runs"}

                </p>

            </header>


            {/* Date range selector */}

            <div
                className={styles.periodSelector}
                style={{flexWrap:"wrap"}}
                role="group"
                aria-label="Progress period"
            >

                {periods.map(value=>(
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

                        {value==="All"
                            ?"All time"
                            :value===26
                                ?"6 months"
                                :`${value} weeks`
                        }

                    </button>
                ))}

            </div>


            {/* Selected period summary */}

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

                <div>

                    <strong>

                        {formatDuration(totalDuration)}

                    </strong>

                    <span>Total running time</span>

                </div>

                <div>

                    <strong>

                        {formatPace(averagePace)}

                        <small> /km</small>

                    </strong>

                    <span>Average pace</span>

                </div>

            </section>

            <p className={styles.description}>

                Showing {displayedWeeks.length} calendar weeks
                from your imported running history,
                including partial weeks.

            </p>


            {/* Performance graphs */}

            <div className={styles.graphGrid}>


                {/* Weekly mileage */}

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

                        <span>
                            Week of {activeWeek.date}
                        </span>

                    </div>

                    <div style={{overflowX:"auto"}}>

                        <div
                            className={styles.mileageGraph}
                            style={{
                                minWidth:Math.max(
                                    280,
                                    displayedWeeks.length*42+40
                                ),
                            }}
                        >

                            <div
                                className={styles.mileageAxis}
                                aria-hidden={true}
                            >

                                {mileageTicks.map(tick=>(
                                    <span key={tick}>
                                        {tick}
                                    </span>
                                ))}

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
                                        key={week.start}
                                        type="button"
                                        aria-pressed={index===activeIndex}
                                        aria-label={`Week of ${week.date}: ${
                                            week.distance.toFixed(1)
                                        } kilometres`}
                                        className={styles.barColumn}
                                        onClick={()=>setSelectedWeek(index)}
                                    >

                                        <div className={styles.barTrack}>

                                            <div
                                                className={`${styles.bar} ${
                                                    index===activeIndex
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

                    </div>

                    <p className={styles.description}>
                        Select a week to explore its statistics.
                        Empty weeks contain no imported runs.
                    </p>

                </section>


                {/* Average pace */}

                <section className={styles.graphSection}>

                    <div className={styles.sectionHeader}>

                        <h2>Average pace</h2>

                        <AndraIcon
                            name="running"
                            size={30}
                        />

                    </div>

                    <div className={styles.selectedMetric}>

                        <strong>

                            {formatPace(activeWeek.pace)}

                            <small> /km</small>

                        </strong>

                        <span>
                            Week of {activeWeek.date}
                        </span>

                    </div>

                    <TrendGraph
                        weeks={displayedWeeks}
                        metric="pace"
                        colour="#756BC6"
                        reverse={true}
                        formatter={formatPace}
                        selectedIndex={activeIndex}
                    />

                    <p className={styles.description}>
                        Total recorded running time divided by
                        distance for runs with both measurements.
                        Includes all workout types.
                    </p>

                </section>


                {/* Heart rate trend */}

                <section className={styles.graphSection}>

                    <div className={styles.sectionHeader}>

                        <h2>Heart rate</h2>

                    </div>

                    <div className={styles.selectedMetric}>

                        <strong>

                            {formatNumber(activeWeek.heartRate)}

                            <small> bpm</small>

                        </strong>

                        <span>
                            Week of {activeWeek.date}
                        </span>

                    </div>

                    <TrendGraph
                        weeks={displayedWeeks}
                        metric="heartRate"
                        colour="#B65383"
                        formatter={formatNumber}
                        selectedIndex={activeIndex}
                    />

                    <p className={styles.description}>
                        Duration-weighted average activity heart rate.
                        Effort, terrain and workout type can affect
                        these measurements.
                    </p>

                </section>


                {/* Cadence trend */}

                <section className={styles.graphSection}>

                    <div className={styles.sectionHeader}>

                        <h2>Running cadence</h2>

                    </div>

                    <div className={styles.selectedMetric}>

                        <strong>

                            {formatNumber(activeWeek.cadence)}

                            <small> spm</small>

                        </strong>

                        <span>
                            Week of {activeWeek.date}
                        </span>

                    </div>

                    <TrendGraph
                        weeks={displayedWeeks}
                        metric="cadence"
                        colour="#798F36"
                        formatter={formatNumber}
                        selectedIndex={activeIndex}
                    />

                    <p className={styles.description}>
                        Duration-weighted average recorded
                        steps per minute.
                    </p>

                </section>

            </div>


            <div className={styles.developmentGrid}>


                {/* Running consistency */}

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

                    <p>Weeks with recorded running</p>

                    <div
                        className={styles.consistencyTrack}
                        role="progressbar"
                        aria-label="Weeks containing recorded runs"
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

                            {activeWeeks} of {displayedWeeks.length} weeks

                        </strong>

                        <span>

                            {completedRuns} completed runs

                        </span>

                    </div>

                </section>


                {/* Recorded highlights */}

                <section className={styles.personalBests}>

                    <div className={styles.sectionHeader}>

                        <h2>Your running highlights</h2>

                        <AndraIcon
                            name="race-pace"
                            size={32}
                        />

                    </div>

                    <div className={styles.bestRow}>

                        <div>

                            <strong>Longest run</strong>

                            <span>

                                {longestRun
                                    ?longestRun.name
                                    :"No recorded runs"
                                }

                            </span>

                        </div>

                        <strong className={styles.bestTime}>

                            {longestRun
                                ?`${(
                                    (longestRun.distance_m??0)/1000
                                ).toFixed(2)} km`
                                :"—"
                            }

                        </strong>

                    </div>

                    <div className={styles.bestRow}>

                        <div>

                            <strong>Highest weekly mileage</strong>

                            <span>Selected period</span>

                        </div>

                        <strong className={styles.bestTime}>

                            {highestMileage.toFixed(1)} km

                        </strong>

                    </div>

                    <div className={styles.bestRow}>

                        <div>

                            <strong>Total running time</strong>

                            <span>Selected period</span>

                        </div>

                        <strong className={styles.bestTime}>

                            {formatDuration(totalDuration)}

                        </strong>

                    </div>

                    {longestRun && (
                        <Link
                            href={`/activities/${longestRun.id}`}
                            className={styles.relatedLink}
                        >

                            <AndraIcon
                                name="running"
                                size={28}
                            />

                            <div>
                                <strong>
                                    Explore your longest run
                                </strong>
                            </div>

                            <strong className={styles.arrow}>
                                →
                            </strong>

                        </Link>
                    )}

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

                    <h3>Every step counts.</h3>

                    <p>

                        You have recorded {completedRuns} runs
                        and covered {totalDistance.toFixed(1)} km
                        during the selected period.

                        {" "}

                        Your running history is ready for
                        personalised training analysis.

                    </p>

                    <small>
                        Personalised coaching not yet enabled
                    </small>

                </section>


                {/* Related pages */}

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

                        <strong className={styles.arrow}>
                            →
                        </strong>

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

                            <span>Preview of race predictions</span>

                        </div>

                        <strong className={styles.arrow}>
                            →
                        </strong>

                    </Link>

                </section>

            </div>

        </div>
    );
}