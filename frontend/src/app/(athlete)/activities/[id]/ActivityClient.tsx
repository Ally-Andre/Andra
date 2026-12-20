"use client";

import{ useState } from "react";
import type{ PointerEvent } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import type{ Database } from "@/types/database";
import styles from "./activity.module.css";


// Database types

type Activity=Pick<
    Database["public"]["Tables"]["activities"]["Row"],
    | "id"
    | "name"
    | "source"
    | "started_at"
    | "distance_m"
    | "timer_time_seconds"
    | "elapsed_time_seconds"
    | "moving_time_seconds"
    | "average_speed_mps"
    | "max_speed_mps"
    | "average_heart_rate_bpm"
    | "max_heart_rate_bpm"
    | "average_cadence_spm"
    | "max_cadence_spm"
    | "elevation_gain_m"
    | "elevation_loss_m"
    | "calories"
    | "average_power_w"
>;

type Lap=Pick<
    Database["public"]["Tables"]["activity_laps"]["Row"],
    | "lap_number"
    | "distance_m"
    | "timer_time_seconds"
    | "average_speed_mps"
    | "average_heart_rate_bpm"
    | "average_cadence_spm"
>;

type Sample=Pick<
    Database["public"]["Tables"]["activity_samples"]["Row"],
    | "sample_index"
    | "elapsed_milliseconds"
    | "distance_m"
    | "speed_mps"
    | "heart_rate_bpm"
    | "cadence_spm"
    | "altitude_m"
    | "power_w"
    | "latitude"
    | "longitude"
>;

interface ActivityClientProps{
    activity:Activity;
    laps:Lap[];
    samples:Sample[];
}

interface GraphPoint{
    time:number;
    value:number|null;
}

interface GraphProps{
    title:string;
    unit:string;
    points:GraphPoint[];
    colour:string;
    fill:string;
    summary:string;
    step?:number;
    reverse?:boolean;
    formatter?:(value:number)=>string;
}


// Formatting utilities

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

    const minutes=Math.floor(
        (rounded%3600)/60
    );

    const remainder=rounded%60;

    const formattedSeconds=String(
        remainder
    ).padStart(2,"0");

    if(hours>0){
        return `${hours}:${String(
            minutes
        ).padStart(2,"0")}:${formattedSeconds}`;
    }

    return `${minutes}:${formattedSeconds}`;
}

function formatDate(value:string){
    return new Intl.DateTimeFormat("en-ZA",{
        weekday:"long",
        day:"numeric",
        month:"long",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}

function formatNumber(value:number|null){
    if(value===null || !Number.isFinite(value)){
        return "—";
    }

    return String(Math.round(value));
}

function formatDistance(distance:number|null){
    return distance===null
        ?"—"
        :(distance/1000).toFixed(2);
}

function getPace(
    speed:number|null,
    distance:number|null=null,
    duration:number|null=null
){
    if(speed!==null && speed>0){
        return 1000/speed;
    }

    if(
        distance!==null &&
        distance>0 &&
        duration!==null &&
        duration>0
    ){
        return duration/(distance/1000);
    }

    return null;
}


// Convert recorded samples into graph points

function createGraphPoints(
    samples:Sample[],
    getValue:(sample:Sample)=>number|null
):GraphPoint[]{
    return samples.map(sample=>{
        const value=getValue(sample);

        return {
            time:sample.elapsed_milliseconds/1000,

            value:value!==null && Number.isFinite(value)
                ?value
                :null,
        };
    });
}


// Individual activity graph

function ActivityGraph({
    title,
    unit,
    points,
    colour,
    fill,
    summary,
    step=10,
    reverse=false,
    formatter=(value)=>String(Math.round(value)),
}:GraphProps){

    const [
        selectedIndex,
        setSelectedIndex,
    ]=useState<number|null>(null);

    const validPoints=points.filter(
        point=>point.value!==null
    );

    if(validPoints.length===0){
        return (
            <section className={styles.graphSection}>
                <div className={styles.graphHeader}>
                    <div>
                        <h2>{title}</h2>
                        <span>{unit}</span>
                    </div>
                </div>

                <p className={styles.description}>
                    No measurements recorded for this activity.
                </p>
            </section>
        );
    }


    // Graph dimensions

    const width=340;
    const height=155;

    const left=42;
    const right=12;
    const top=14;
    const bottom=28;

    const graphWidth=width-left-right;
    const graphHeight=height-top-bottom;


    // Calculate graph boundaries

    const bounds=validPoints.reduce(
        (result,point)=>({
            min:Math.min(result.min,point.value!),
            max:Math.max(result.max,point.value!),
        }),
        {
            min:Infinity,
            max:-Infinity,
        }
    );

    const rawMinimum=Math.floor(
        (bounds.min-step)/step
    )*step;

    const minimum=reverse
        ?Math.max(0,rawMinimum)
        :rawMinimum;

    const maximum=Math.max(
        minimum+step,
        Math.ceil((bounds.max+step)/step)*step
    );

    const range=maximum-minimum;

    const endTime=Math.max(
        points[points.length-1]?.time??0,
        1
    );


    // Graph coordinate conversions

    function getX(time:number){
        return left+time/endTime*graphWidth;
    }

    function getY(value:number){
        const position=(value-minimum)/range;

        return reverse
            ?top+position*graphHeight
            :top+(1-position)*graphHeight;
    }


    // Select nearest recorded timestamp

    function selectPoint(
        event:PointerEvent<SVGSVGElement>
    ){
        const bounds=event.currentTarget
            .getBoundingClientRect();

        if(bounds.width===0){
            return;
        }

        const x=(
            event.clientX-bounds.left
        )/bounds.width*width;

        const position=Math.max(
            0,
            Math.min(1,(x-left)/graphWidth)
        );

        const targetTime=position*endTime;

        let nearestIndex=0;
        let nearestDistance=Infinity;

        points.forEach((point,index)=>{
            const distance=Math.abs(
                point.time-targetTime
            );

            if(distance<nearestDistance){
                nearestDistance=distance;
                nearestIndex=index;
            }
        });

        setSelectedIndex(nearestIndex);
    }


    // Find last valid measurement

    let lastValidIndex=0;

    points.forEach((point,index)=>{
        if(point.value!==null){
            lastValidIndex=index;
        }
    });

    const activeIndex=Math.min(
        selectedIndex??lastValidIndex,
        points.length-1
    );

    const activePoint=points[activeIndex];


    // Build graph segments without inventing missing values

    const segments:GraphPoint[][]=[];

    let currentSegment:GraphPoint[]=[];

    for(const point of points){
        const previous=currentSegment[
            currentSegment.length-1
        ];

        if(
            point.value===null ||
            (previous && point.time-previous.time>30)
        ){
            if(currentSegment.length>0){
                segments.push(currentSegment);

                currentSegment=[];
            }

            if(point.value===null){
                continue;
            }
        }

        currentSegment.push(point);
    }

    if(currentSegment.length>0){
        segments.push(currentSegment);
    }


    // Construct line and filled area paths

    const paths=segments.map(segment=>{
        const coordinates=segment.map(
            point=>`${getX(point.time)},${getY(point.value!)}`
        );

        const line=`M${coordinates.join(" L")}`;

        const first=segment[0];

        const last=segment[segment.length-1];

        const area=`${line}
            L${getX(last.time)},${top+graphHeight}
            L${getX(first.time)},${top+graphHeight} Z`;

        return {
            line,
            area,
        };
    });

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


                {/* Recorded graph segments */}

                {paths.map((path,index)=>(
                    <g key={index}>

                        <path
                            d={path.area}
                            fill={fill}
                        />

                        <path
                            d={path.line}
                            fill="none"
                            stroke={colour}
                            strokeWidth={2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                        />

                    </g>
                ))}


                {/* Selected timestamp indicator */}

                <line
                    x1={getX(activePoint.time)}
                    x2={getX(activePoint.time)}
                    y1={top}
                    y2={top+graphHeight}
                    stroke={colour}
                    strokeDasharray="4 4"
                    opacity={0.6}
                />

                {activePoint.value!==null && (
                    <circle
                        cx={getX(activePoint.time)}
                        cy={getY(activePoint.value)}
                        r={4.5}
                        fill={colour}
                        stroke="var(--colour-ivory)"
                        strokeWidth={2}
                    />
                )}


                {/* Time axis */}

                {[0,endTime/2,endTime].map((time,index)=>(
                    <text
                        key={index}
                        x={getX(time)}
                        y={height-6}
                        textAnchor={
                            index===0
                                ?"start"
                                :index===2
                                    ?"end"
                                    :"middle"
                        }
                        className={styles.axisLabel}
                    >
                        {formatTime(time)}
                    </text>
                ))}

            </svg>


            {/* Graph inspection */}

            <div className={styles.graphInspector}>

                <input
                    type="range"
                    min={0}
                    max={points.length-1}
                    step={1}
                    value={activeIndex}
                    aria-label={`Inspect ${title} measurement`}
                    aria-valuetext={
                        `${formatTime(activePoint.time)}: ${
                            activePoint.value===null
                                ?"No measurement"
                                :formatter(activePoint.value)
                        }`
                    }
                    onChange={event=>setSelectedIndex(
                        Number(event.target.value)
                    )}
                    style={{accentColor:colour}}
                    className={styles.graphSlider}
                />

                <div className={styles.inspectorValue}>

                    <span>
                        {formatTime(activePoint.time)} elapsed
                    </span>

                    <strong>
                        {activePoint.value===null
                            ?"No measurement"
                            :`${formatter(activePoint.value)} ${unit}`
                        }
                    </strong>

                </div>

            </div>

        </section>
    );
}


// GPS route preview

function ActivityRoute({
    samples,
}:{
    samples:Sample[];
}){

    const coordinates=samples.flatMap(sample=>{
        if(
            sample.latitude===null ||
            sample.longitude===null ||
            !Number.isFinite(sample.latitude) ||
            !Number.isFinite(sample.longitude)
        ){
            return [];
        }

        return [{
            latitude:sample.latitude,
            longitude:sample.longitude,
            index:sample.sample_index,
        }];
    });

    if(coordinates.length<2){
        return null;
    }

    const bounds=coordinates.reduce(
        (result,point)=>({
            minLat:Math.min(result.minLat,point.latitude),
            maxLat:Math.max(result.maxLat,point.latitude),
            minLon:Math.min(result.minLon,point.longitude),
            maxLon:Math.max(result.maxLon,point.longitude),
        }),
        {
            minLat:Infinity,
            maxLat:-Infinity,
            minLon:Infinity,
            maxLon:-Infinity,
        }
    );

    const width=340;
    const height=200;
    const padding=20;

    const latitudeCorrection=Math.cos(
        (bounds.minLat+bounds.maxLat)/2*Math.PI/180
    );

    const horizontalRange=(
        bounds.maxLon-bounds.minLon
    )*latitudeCorrection;

    const verticalRange=bounds.maxLat-bounds.minLat;

    const scale=Math.min(
        (width-padding*2)/Math.max(horizontalRange,0.000001),
        (height-padding*2)/Math.max(verticalRange,0.000001)
    );

    const offsetX=(width-horizontalRange*scale)/2;

    const offsetY=(height-verticalRange*scale)/2;

    const points=coordinates.map(point=>({
        x:offsetX+
            (point.longitude-bounds.minLon)*
            latitudeCorrection*scale,

        y:offsetY+
            (bounds.maxLat-point.latitude)*scale,

        index:point.index,
    }));

    const path=points.map((point,index)=>{
        const previous=points[index-1];

        const command=index===0 ||
            point.index!==previous.index+1
                ?"M"
                :"L";

        return `${command}${point.x},${point.y}`;
    }).join(" ");

    const first=points[0];
    const last=points[points.length-1];

    return (
        <section className={styles.graphSection}>

            <div className={styles.graphHeader}>

                <div>
                    <h2>Your route</h2>
                    <span>GPS recording</span>
                </div>

                <AndraIcon
                    name="running"
                    size={30}
                />

            </div>

            <svg
                viewBox={`0 0 ${width} ${height}`}
                className={styles.graph}
                role="img"
                aria-label="Recorded GPS route outline"
            >

                <rect
                    width={width}
                    height={height}
                    rx={20}
                    fill="rgba(140,146,232,0.08)"
                />

                <path
                    d={path}
                    fill="none"
                    stroke="var(--colour-violet)"
                    strokeWidth={8}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.12}
                />

                <path
                    d={path}
                    fill="none"
                    stroke="#756BC6"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                />

                <circle
                    cx={first.x}
                    cy={first.y}
                    r={5}
                    fill="#798F36"
                    stroke="var(--colour-ivory)"
                    strokeWidth={2}
                />

                <circle
                    cx={last.x}
                    cy={last.y}
                    r={5}
                    fill="var(--colour-pink)"
                    stroke="var(--colour-violet)"
                    strokeWidth={2}
                />

            </svg>

            <p className={styles.description}>
                Green: start · Pink: finish.
                Route outline without a street map.
            </p>

        </section>
    );
}


// Main activity component

export default function ActivityClient({
    activity,
    laps,
    samples,
}:ActivityClientProps){

    const averagePace=getPace(
        activity.average_speed_mps,
        activity.distance_m,
        activity.timer_time_seconds
    );


    // Recorded pace

    const pace=createGraphPoints(
        samples,
        sample=>{
            const value=getPace(sample.speed_mps);

            // Exclude stopped and very slow readings
            // from the pace graph.

            return value!==null && value<=1200
                ?value
                :null;
        }
    );


    // Remaining recorded measurements

    const heartRate=createGraphPoints(
        samples,
        sample=>sample.heart_rate_bpm
    );

    const elevation=createGraphPoints(
        samples,
        sample=>sample.altitude_m
    );

    const cadence=createGraphPoints(
        samples,
        sample=>sample.cadence_spm
    );

    const power=createGraphPoints(
        samples,
        sample=>sample.power_w
    );

    const hasPower=power.some(
        point=>point.value!==null
    );

    const hasGps=samples.some(
        sample=>sample.latitude!==null &&
                sample.longitude!==null
    );


    return (
        <div className={styles.activity}>

            <Link
                href="/activities"
                className={styles.back}
            >
                ← Activities
            </Link>


            {/* Activity header */}

            <header className={styles.header}>

                <h1>{activity.name}</h1>

                <p>
                    {formatDate(activity.started_at)}
                    {" · "}
                    {activity.source==="garmin"
                        ?"Garmin"
                        :"Recorded activity"
                    }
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

                    {formatDistance(activity.distance_m)}

                    <span> km</span>

                </div>

                <div className={styles.metrics}>

                    <div>
                        <span>Avg. pace / km</span>

                        <strong>
                            {formatTime(averagePace)}
                        </strong>
                    </div>

                    <div>
                        <span>Duration</span>

                        <strong>
                            {formatTime(
                                activity.timer_time_seconds
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Avg. heart rate</span>

                        <strong>
                            {formatNumber(
                                activity.average_heart_rate_bpm
                            )}
                            <small> bpm</small>
                        </strong>
                    </div>

                    <div>
                        <span>Max. heart rate</span>

                        <strong>
                            {formatNumber(
                                activity.max_heart_rate_bpm
                            )}
                            <small> bpm</small>
                        </strong>
                    </div>

                    <div>
                        <span>Avg. cadence</span>

                        <strong>
                            {formatNumber(
                                activity.average_cadence_spm
                            )}
                            <small> spm</small>
                        </strong>
                    </div>

                    <div>
                        <span>Elevation gain</span>

                        <strong>
                            {formatNumber(
                                activity.elevation_gain_m
                            )}
                            <small> m</small>
                        </strong>
                    </div>

                    <div>
                        <span>Moving time</span>

                        <strong>
                            {formatTime(
                                activity.moving_time_seconds
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Elapsed time</span>

                        <strong>
                            {formatTime(
                                activity.elapsed_time_seconds
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Calories (device estimate)</span>

                        <strong>
                            {formatNumber(activity.calories)}
                            <small> kcal</small>
                        </strong>
                    </div>

                </div>

            </section>


            {/* GPS route */}

            {hasGps && (
                <ActivityRoute samples={samples}/>
            )}


            {/* Activity graphs */}

            <section
                className={styles.graphs}
                key={activity.id}
            >

                <div className={styles.sectionHeading}>

                    <h2>Your run in detail.</h2>

                    <p>
                        {samples.length} recorded measurements.
                        Select a point to explore how your
                        run changed over time.
                    </p>

                </div>

                <ActivityGraph
                    title="Pace"
                    unit="min/km"
                    points={pace}
                    colour="#756BC6"
                    fill="rgba(140,146,232,0.25)"
                    summary={`${formatTime(averagePace)} avg.`}
                    step={30}
                    reverse={true}
                    formatter={formatTime}
                />

                <ActivityGraph
                    title="Heart rate"
                    unit="bpm"
                    points={heartRate}
                    colour="#B65383"
                    fill="rgba(243,169,199,0.4)"
                    summary={`${formatNumber(
                        activity.average_heart_rate_bpm
                    )} bpm avg.`}
                />

                <ActivityGraph
                    title="Elevation"
                    unit="m"
                    points={elevation}
                    colour="#798F36"
                    fill="rgba(201,243,75,0.35)"
                    summary={`${formatNumber(
                        activity.elevation_gain_m
                    )} m gain`}
                    step={10}
                />

                <ActivityGraph
                    title="Cadence"
                    unit="spm"
                    points={cadence}
                    colour="#302456"
                    fill="rgba(48,36,86,0.12)"
                    summary={`${formatNumber(
                        activity.average_cadence_spm
                    )} spm avg.`}
                    step={10}
                />

                {hasPower && (
                    <ActivityGraph
                        title="Running power"
                        unit="W"
                        points={power}
                        colour="#756BC6"
                        fill="rgba(140,146,232,0.25)"
                        summary={
                            activity.average_power_w===null
                                ?"Recorded power"
                                :`${formatNumber(
                                    activity.average_power_w
                                )} W avg.`
                        }
                        step={20}
                    />
                )}

            </section>

            <p className={styles.description}>
                The pace graph excludes stopped readings
                and instantaneous paces slower than
                20:00/km. Missing measurements remain gaps.
            </p>


            {/* Individual recorded laps */}

            <section className={styles.splits}>

                <div className={styles.sectionHeader}>

                    <h2>Run breakdown</h2>

                    <AndraIcon
                        name="progress"
                        size={30}
                    />

                </div>

                <p className={styles.description}>
                    {laps.length} recorded laps
                </p>

                <div className={styles.tableWrapper}>

                    <table className={styles.splitTable}>

                        <thead>
                            <tr>
                                <th scope="col">Lap</th>
                                <th scope="col">Distance</th>
                                <th scope="col">Pace / km</th>
                                <th scope="col">Time</th>
                                <th scope="col">HR</th>
                                <th scope="col">Cadence</th>
                            </tr>
                        </thead>

                        <tbody>

                            {laps.map(lap=>(
                                <tr key={lap.lap_number}>

                                    <td>
                                        {lap.lap_number}
                                    </td>

                                    <td>
                                        {formatDistance(
                                            lap.distance_m
                                        )} km
                                    </td>

                                    <td>
                                        <strong>
                                            {formatTime(
                                                getPace(
                                                    lap.average_speed_mps,
                                                    lap.distance_m,
                                                    lap.timer_time_seconds
                                                )
                                            )}
                                        </strong>
                                    </td>

                                    <td>
                                        {formatTime(
                                            lap.timer_time_seconds
                                        )}
                                    </td>

                                    <td>
                                        {formatNumber(
                                            lap.average_heart_rate_bpm
                                        )} bpm
                                    </td>

                                    <td>
                                        {formatNumber(
                                            lap.average_cadence_spm
                                        )} spm
                                    </td>

                                </tr>
                            ))}

                        </tbody>

                    </table>

                </div>

                {laps.length===0 && (
                    <p className={styles.description}>
                        No individual laps recorded.
                    </p>
                )}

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
                    Your activity has been imported successfully.
                    Personalised workout analysis and comparisons
                    against your training targets will become
                    available when coaching analysis is enabled.
                </p>

                <Link
                    href="/training"
                    className={styles.analysisLink}
                >
                    View training plan →
                </Link>

            </section>


            {/* Data status */}

            <p className={styles.dataStatus}>

                {activity.source==="garmin"
                    ?"Imported from Garmin"
                    :"Recorded activity"
                }

                {" · "}

                {samples.length} measurements

                {" · "}

                {laps.length} laps

            </p>

        </div>
    );
}