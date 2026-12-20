"use client";

import{ useState } from "react";
import type{ PointerEvent } from "react";
import{ useParams } from "next/navigation";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import{
    activities,
    formatTime,
    getMetrics,
    getDemoSamples,
    average,
} from "../data";
import styles from "./activity.module.css";

interface GraphProps{
    title:string;
    unit:string;
    values:number[];
    colour:string;
    fill:string;
    summary:string;
    step?:number;
    reverse?:boolean;
    formatter?:(value:number)=>string;
}

function ActivityGraph({
    title,
    unit,
    values,
    colour,
    fill,
    summary,
    step=10,
    reverse=false,
    formatter=(value)=>String(Math.round(value)),
}:GraphProps){
    const [selectedIndex,setSelectedIndex]=useState<number|null>(null);

    if(values.length===0){
        return null;
    }

    const width=340;
    const height=155;

    const left=42;
    const right=12;
    const top=14;
    const bottom=28;

    const graphWidth=width-left-right;
    const graphHeight=height-top-bottom;

    const minimum=Math.floor(
        (Math.min(...values)-step)/step
    )*step;

    const maximum=Math.ceil(
        (Math.max(...values)+step)/step
    )*step;

    const range=maximum-minimum;

    function getX(index:number){
        return left+
            index/Math.max(values.length-1,1)*graphWidth;
    }

    function getY(value:number){
        const position=(value-minimum)/range;

        return reverse
            ?top+position*graphHeight
            :top+(1-position)*graphHeight;
    }

    function selectPoint(event:PointerEvent<SVGSVGElement>){
        const bounds=event.currentTarget.getBoundingClientRect();

        if(bounds.width===0){
            return;
        }

        const x=(event.clientX-bounds.left)/bounds.width*width;

        const position=(x-left)/graphWidth;

        const index=Math.round(
            position*(values.length-1)
        );

        setSelectedIndex(
            Math.max(0,Math.min(values.length-1,index))
        );
    }

    const activeIndex=Math.min(
        selectedIndex??values.length-1,
        values.length-1
    );

    const points=values.map(
        (value,index)=>`${getX(index)},${getY(value)}`
    );

    const line=`M${points.join(" L")}`;

    const area=`${line}
        L${getX(values.length-1)},${top+graphHeight}
        L${left},${top+graphHeight} Z`;

    const ticks=[
        minimum,
        minimum+range/2,
        maximum,
    ];

    return (
        <section className={styles.graphSection}>

            <div className={styles.graphHeader}>

                <div>
                    <h2>{title}</h2>
                    <span>{unit}</span>
                </div>

                <strong>{summary}</strong>

            </div>

            <svg
                viewBox={`0 0 ${width} ${height}`}
                className={styles.graph}
                role="img"
                aria-label={`${title} graph. ${summary}`}
                onPointerDown={selectPoint}
                onPointerMove={event=>{
                    if(event.pointerType==="mouse"){
                        selectPoint(event);
                    }
                }}
                onPointerLeave={()=>setSelectedIndex(null)}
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

                <path
                    d={area}
                    fill={fill}
                />

                <path
                    d={line}
                    fill="none"
                    stroke={colour}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                />

                {selectedIndex!==null && (
                    <line
                        x1={getX(activeIndex)}
                        x2={getX(activeIndex)}
                        y1={top}
                        y2={top+graphHeight}
                        stroke={colour}
                        strokeDasharray="4 4"
                        opacity={0.6}
                    />
                )}

                <circle
                    cx={getX(activeIndex)}
                    cy={getY(values[activeIndex])}
                    r={4.5}
                    fill={colour}
                    stroke="var(--colour-ivory)"
                    strokeWidth={2}
                />

                <text
                    x={left}
                    y={height-6}
                    className={styles.axisLabel}
                >
                    Split 1
                </text>

                {values.length>1 && (
                    <text
                        x={width-right}
                        y={height-6}
                        textAnchor="end"
                        className={styles.axisLabel}
                    >
                        Split {values.length}
                    </text>
                )}

            </svg>

            {/* Graph inspection */}

            <div className={styles.graphInspector}>

                <input
                    type="range"
                    min={0}
                    max={values.length-1}
                    step={1}
                    value={activeIndex}
                    aria-label={`Select ${title} split`}
                    aria-valuetext={`Split ${activeIndex+1}: ${formatter(values[activeIndex])} ${unit}`}
                    onChange={event=>setSelectedIndex(
                        Number(event.target.value)
                    )}
                    style={{accentColor:colour}}
                    className={styles.graphSlider}
                />

                <div className={styles.inspectorValue}>
                    <span>Split {activeIndex+1}</span>

                    <strong>
                        {formatter(values[activeIndex])} {unit}
                    </strong>
                </div>

            </div>

        </section>
    );
}

export default function Activity(){
    const params=useParams<{id:string}>();

    const activity=activities.find(
        item=>item.id===Number(params.id)
    );

    if(!activity){
        return (
            <div className={styles.activity}>
                <h1>Activity not found.</h1>

                <Link
                    href="/activities"
                    className={styles.back}
                >
                    ← Back to activities
                </Link>
            </div>
        );
    }

    const metrics=getMetrics(activity);
    const samples=getDemoSamples(activity);

    const pace=samples.map(sample=>sample.pace);
    const heartRate=samples.map(sample=>sample.heartRate);
    const elevation=samples.map(sample=>sample.elevation);
    const cadence=samples.map(sample=>sample.cadence);
    const power=samples.map(sample=>sample.power);

    return (
        <div className={styles.activity}>

            <Link
                href="/activities"
                className={styles.back}
            >
                ← Activities
            </Link>

            <header className={styles.header}>
                <h1>{activity.name}.</h1>

                <p>
                    {activity.date} · {activity.type}
                    {" · "}Example data
                </p>
            </header>

            {/* Activity overview */}

            <section className={styles.overview}>

                <div className={styles.overviewHeader}>
                    <span>Activity overview</span>

                    <AndraIcon
                        name="running"
                        size={44}
                    />
                </div>

                <div className={styles.distance}>
                    {metrics.distance.toFixed(1)}
                    <span> km</span>
                </div>

                <div className={styles.metrics}>

                    <div>
                        <span>Avg. pace / km</span>

                        <strong>
                            {formatTime(metrics.pace)}
                        </strong>
                    </div>

                    <div>
                        <span>Duration</span>

                        <strong>
                            {formatTime(metrics.duration)}
                        </strong>
                    </div>

                    <div>
                        <span>Avg. heart rate</span>

                        <strong>
                            {activity.heartRate}
                            <small> bpm</small>
                        </strong>
                    </div>

                    <div>
                        <span>Fastest split / km</span>

                        <strong>
                            {formatTime(Math.min(...pace))}
                        </strong>
                    </div>

                    <div>
                        <span>Sample cadence</span>

                        <strong>
                            {average(cadence)}
                            <small> spm</small>
                        </strong>
                    </div>

                    <div>
                        <span>Sample power</span>

                        <strong>
                            {average(power)}
                            <small> W</small>
                        </strong>
                    </div>

                </div>

            </section>

            {/* Individual activity graphs */}

            <section className={styles.graphs} key={activity.id}>

                <div className={styles.sectionHeading}>
                    <h2>Your run in detail.</h2>

                    <p>
                        Example splits and simulated sensor readings.
                        Select a point to explore each graph.
                    </p>
                </div>

                <ActivityGraph
                    title="Pace"
                    unit="min/km"
                    values={pace}
                    colour="#756BC6"
                    fill="rgba(140,146,232,0.25)"
                    summary={`${formatTime(metrics.pace)} /km avg.`}
                    step={15}
                    reverse={true}
                    formatter={formatTime}
                />

                <ActivityGraph
                    title="Heart rate"
                    unit="bpm"
                    values={heartRate}
                    colour="#B65383"
                    fill="rgba(243,169,199,0.4)"
                    summary={`${Math.max(...heartRate)} bpm max`}
                />

                <ActivityGraph
                    title="Elevation"
                    unit="m"
                    values={elevation}
                    colour="#798F36"
                    fill="rgba(201,243,75,0.35)"
                    summary={`${Math.max(...elevation)} m max`}
                    step={20}
                />

                <ActivityGraph
                    title="Cadence"
                    unit="spm"
                    values={cadence}
                    colour="#302456"
                    fill="rgba(48,36,86,0.12)"
                    summary={`${average(cadence)} spm`}
                    step={5}
                />

                <ActivityGraph
                    title="Running power"
                    unit="W"
                    values={power}
                    colour="#756BC6"
                    fill="rgba(140,146,232,0.25)"
                    summary={`${average(power)} W`}
                    step={20}
                />

            </section>

            {/* Running splits */}

            <section className={styles.splits}>

                <div className={styles.sectionHeader}>
                    <h2>Run breakdown</h2>

                    <AndraIcon
                        name="progress"
                        size={30}
                    />
                </div>

                <p className={styles.description}>
                    {activity.type==="Intervals"
                        ?"Individual workout segments"
                        :"Kilometre-by-kilometre splits"}
                </p>

                <div className={styles.tableWrapper}>

                    <table className={styles.splitTable}>

                        <thead>
                            <tr>
                                <th scope="col">Split</th>
                                <th scope="col">Distance</th>
                                <th scope="col">Pace / km</th>
                                <th scope="col">Time</th>
                            </tr>
                        </thead>

                        <tbody>
                            {activity.laps.map((lap,index)=>(
                                <tr key={index}>
                                    <td>{lap.name}</td>

                                    <td>
                                        {lap.distance.toFixed(1)} km
                                    </td>

                                    <td>
                                        <strong>
                                            {formatTime(
                                                lap.duration/lap.distance
                                            )}
                                        </strong>
                                    </td>

                                    <td>
                                        {formatTime(lap.duration)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>

                    </table>

                </div>

            </section>

            {/* Andre's analysis */}

            <section className={styles.analysis}>

                <div className={styles.analysisHeader}>
                    <AndraIcon
                        name="andre"
                        size={30}
                    />

                    <h2>Andre&apos;s analysis</h2>
                </div>

                <h3>Every run tells a story.</h3>

                <p>
                    Once your Garmin data is connected,
                    I&apos;ll analyse your pace, effort,
                    heart rate and running performance
                    to help you understand what went well
                    and how we should approach your next run.
                </p>

                <Link
                    href="/training"
                    className={styles.analysisLink}
                >
                    View training plan →
                </Link>

            </section>

            <p className={styles.dataStatus}>
                Garmin not connected · Example activity data
            </p>

        </div>
    );
}