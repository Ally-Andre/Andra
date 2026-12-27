import type{ SustainedEffort } from "./efforts";

export interface CalibrationSample{
    elapsed_milliseconds:number|null;
    distance_m:number|null;
    heart_rate_bpm:number|null;
    altitude_m:number|null;
}

export interface CalibrationActivity{
    activityId:string;
    activityName:string;
    startedAt:string;
    recordedMaxHeartRate:number|null;
    recordedRestingHeartRate:number|null;
    samples:CalibrationSample[];
    efforts:SustainedEffort[];
}

export interface CalibratedEffort{
    activityId:string;
    activityName:string;
    startedAt:string;
    durationSeconds:number;
    paceSecondsPerKm:number;
    averageHeartRate:number;
    heartRateReserveFraction:number;
    estimatedCapacity:number;
    heartRateVariation:number;
    speedVariation:number;
}

interface WindowMeasurement{
    distanceM:number;
    averageSpeedMps:number;
    averageHeartRate:number;
    grade:number;
}

export interface CalibrationResult{
    status:"available"|"insufficient_data";
    estimatedCapacity:number|null;
    activitiesAnalysed:number;
    qualifyingActivities:number;
    evidence:CalibratedEffort[];
}


// Initial model safeguards

const minimumDurationSeconds=600;
const maximumDurationSeconds=1800;

const minimumHeartRateReserve=0.60;
const maximumHeartRateReserve=0.90;

const maximumSpeedVariation=0.12;
const maximumHeartRateVariation=12;

const maximumBlockGrade=0.025;

const minimumHeartRateCoverage=0.90;
const minimumAltitudeCoverage=0.95;

const restingOxygenCost=3.5;


// Number validation

function isFiniteNumber(value:unknown):value is number{
    return typeof value==="number"&&
        Number.isFinite(value);
}


// Measure a specific section of an effort

function measureWindow(
    samples:CalibrationSample[],
    startMs:number,
    endMs:number
):WindowMeasurement|null{
    const durationMs=endMs-startMs;

    if(durationMs<=0){
        return null;
    }

    let distanceM=0;
    let coveredMs=0;

    let heartRateWeighted=0;
    let heartRateCoveredMs=0;

    let elevationChangeM=0;
    let altitudeCoveredMs=0;

    for(let index=1;index<samples.length;index++){
        const first=samples[index-1];
        const second=samples[index];

        const firstTime=first.elapsed_milliseconds;
        const secondTime=second.elapsed_milliseconds;

        if(
            !isFiniteNumber(firstTime) ||
            !isFiniteNumber(secondTime) ||
            secondTime<=firstTime
        ){
            continue;
        }

        const overlapStart=Math.max(
            firstTime,
            startMs
        );

        const overlapEnd=Math.min(
            secondTime,
            endMs
        );

        if(overlapEnd<=overlapStart){
            continue;
        }

        const intervalMs=secondTime-firstTime;

        if(intervalMs>30000){
            return null;
        }

        const firstDistance=first.distance_m;
        const secondDistance=second.distance_m;

        if(
            !isFiniteNumber(firstDistance) ||
            !isFiniteNumber(secondDistance) ||
            secondDistance<firstDistance
        ){
            return null;
        }

        const speedMps=
            (secondDistance-firstDistance)/
            (intervalMs/1000);

        if(speedMps>12){
            return null;
        }

        const overlapMs=overlapEnd-overlapStart;

        const startFraction=
            (overlapStart-firstTime)/intervalMs;

        const endFraction=
            (overlapEnd-firstTime)/intervalMs;

        distanceM+=
            (secondDistance-firstDistance)*
            (endFraction-startFraction);

        coveredMs+=overlapMs;


        // Time-weighted heart rate

        if(
            isFiniteNumber(first.heart_rate_bpm) &&
            isFiniteNumber(second.heart_rate_bpm) &&
            first.heart_rate_bpm>0 &&
            second.heart_rate_bpm>0
        ){
            const change=
                second.heart_rate_bpm-first.heart_rate_bpm;

            const startHr=
                first.heart_rate_bpm+
                change*startFraction;

            const endHr=
                first.heart_rate_bpm+
                change*endFraction;

            heartRateWeighted+=
                ((startHr+endHr)/2)*overlapMs;

            heartRateCoveredMs+=overlapMs;
        }


        // Net elevation change

        if(
            isFiniteNumber(first.altitude_m) &&
            isFiniteNumber(second.altitude_m)
        ){
            elevationChangeM+=
                (second.altitude_m-first.altitude_m)*
                (endFraction-startFraction);

            altitudeCoveredMs+=overlapMs;
        }
    }

    if(
        coveredMs/durationMs<0.995 ||
        heartRateCoveredMs/durationMs<
            minimumHeartRateCoverage ||
        altitudeCoveredMs/durationMs<
            minimumAltitudeCoverage ||
        distanceM<=0
    ){
        return null;
    }

    return{
        distanceM,

        averageSpeedMps:
            distanceM/(durationMs/1000),

        averageHeartRate:
            heartRateWeighted/heartRateCoveredMs,

        grade:
            elevationChangeM/distanceM,
    };
}


// Estimate oxygen demand using the Daniels
// running-speed cost equation.

function calculateRunningCost(speedMps:number){
    const speedMetresPerMinute=speedMps*60;

    return (
        -4.6+
        0.182258*speedMetresPerMinute+
        0.000104*speedMetresPerMinute**2
    );
}


// Calibrate one sustained effort

export function calibrateEffort(
    activity:CalibrationActivity,
    effort:Pick<
        SustainedEffort,
        "durationSeconds"|"startElapsedMs"|"endElapsedMs"
    >
):CalibratedEffort|null{
    if(
        effort.durationSeconds<
            minimumDurationSeconds ||
        effort.durationSeconds>
            maximumDurationSeconds
    ){
        return null;
    }

    const maxHr=activity.recordedMaxHeartRate;
    const restingHr=activity.recordedRestingHeartRate;

    if(
        !isFiniteNumber(maxHr) ||
        !isFiniteNumber(restingHr) ||
        restingHr<=0 ||
        maxHr<=restingHr
    ){
        return null;
    }

    const startMs=effort.startElapsedMs;
    const endMs=effort.endElapsedMs;

    if(
        !Number.isFinite(startMs) ||
        !Number.isFinite(endMs) ||
        Math.abs(
            (endMs-startMs)/1000-effort.durationSeconds
        )>1
    ){
        return null;
    }


    // Measure three equally sized sections
    // to check pace, HR and elevation stability.

    const durationMs=endMs-startMs;
    const blockDurationMs=durationMs/3;

    const blocks:WindowMeasurement[]=[];

    for(let index=0;index<3;index++){
        const blockStart=
            startMs+index*blockDurationMs;

        const blockEnd=
            index===2
                ?endMs
                :blockStart+blockDurationMs;

        const block=measureWindow(
            activity.samples,
            blockStart,
            blockEnd
        );

        if(block===null){
            return null;
        }

        if(Math.abs(block.grade)>maximumBlockGrade){
            return null;
        }

        blocks.push(block);
    }


    // Check speed stability

    const averageSpeed=blocks.reduce(
        (total,block)=>total+block.averageSpeedMps,
        0
    )/blocks.length;

    const speedVariation=Math.max(
        ...blocks.map(block=>
            Math.abs(
                block.averageSpeedMps-averageSpeed
            )/averageSpeed
        )
    );

    if(speedVariation>maximumSpeedVariation){
        return null;
    }


    // Check heart rate stability

    const heartRates=blocks.map(
        block=>block.averageHeartRate
    );

    const heartRateVariation=
        Math.max(...heartRates)-
        Math.min(...heartRates);

    if(
        heartRateVariation>
        maximumHeartRateVariation
    ){
        return null;
    }

    const wholeWindow=measureWindow(
        activity.samples,
        startMs,
        endMs
    );

    if(wholeWindow===null){
        return null;
    }

    const averageHeartRate=
        wholeWindow.averageHeartRate;


    // Calculate heart rate reserve fraction

    const reserveFraction=
        (averageHeartRate-restingHr)/
        (maxHr-restingHr);

    if(
        reserveFraction<minimumHeartRateReserve ||
        reserveFraction>maximumHeartRateReserve
    ){
        return null;
    }


    // Estimate effective aerobic capacity.
    //
    // This uses the approximate relationship between
    // HR reserve and oxygen uptake reserve.
    // It is an experimental running capacity proxy,
    // not a measured VO2 max.

    const runningCost=calculateRunningCost(
        wholeWindow.averageSpeedMps
    );

    if(runningCost<=restingOxygenCost){
        return null;
    }

    const estimatedCapacity=
        restingOxygenCost+
        (runningCost-restingOxygenCost)/
        reserveFraction;

    if(
        !Number.isFinite(estimatedCapacity) ||
        estimatedCapacity<15 ||
        estimatedCapacity>85
    ){
        return null;
    }

    return{
        activityId:activity.activityId,
        activityName:activity.activityName,
        startedAt:activity.startedAt,

        durationSeconds:effort.durationSeconds,

        paceSecondsPerKm:
            1000/wholeWindow.averageSpeedMps,

        averageHeartRate,

        heartRateReserveFraction:reserveFraction,

        estimatedCapacity,

        heartRateVariation,

        speedVariation,
    };
}


// Search an entire running activity for stable windows

export interface CalibrationWindowSearch{
    windowsTested:number;
    acceptedWindows:number;
    bestEffort:CalibratedEffort|null;
}

export function scanCalibrationWindows(
    activity:CalibrationActivity
):CalibrationWindowSearch{
    const result:CalibrationWindowSearch={
        windowsTested:0,
        acceptedWindows:0,
        bestEffort:null,
    };

    const timestamps=activity.samples
        .map(sample=>sample.elapsed_milliseconds)
        .filter(isFiniteNumber);

    if(timestamps.length<2){
        return result;
    }

    const firstMs=timestamps.reduce(
        (first,value)=>Math.min(first,value)
    );

    const lastMs=timestamps.reduce(
        (last,value)=>Math.max(last,value)
    );

    const searchStepMs=60000;

    const durations=[
        600,
        1200,
        1800,
    ];

    const examined=new Set<string>();

    function inspectWindow(
        startMs:number,
        durationSeconds:number
    ){
        const endMs=
            startMs+durationSeconds*1000;

        if(startMs<firstMs||endMs>lastMs){
            return;
        }

        const key=`${startMs}:${endMs}`;

        if(examined.has(key)){
            return;
        }

        examined.add(key);

        result.windowsTested++;

        const candidate=calibrateEffort(
            activity,
            {
                startElapsedMs:startMs,
                endElapsedMs:endMs,
                durationSeconds,
            }
        );

        if(candidate===null){
            return;
        }

        result.acceptedWindows++;

        const previous=result.bestEffort;

        if(
            previous===null ||
            candidate.durationSeconds>
                previous.durationSeconds ||
            (
                candidate.durationSeconds===
                    previous.durationSeconds &&
                candidate.heartRateVariation<
                    previous.heartRateVariation
            ) ||
            (
                candidate.durationSeconds===
                    previous.durationSeconds &&
                candidate.heartRateVariation===
                    previous.heartRateVariation &&
                candidate.speedVariation<
                    previous.speedVariation
            )
        ){
            result.bestEffort=candidate;
        }
    }

    // Search regularly spaced windows across the run.

    for(const duration of durations){
        const durationMs=duration*1000;

        if(lastMs-firstMs<durationMs){
            continue;
        }

        for(
            let startMs=firstMs;
            startMs+durationMs<=lastMs;
            startMs+=searchStepMs
        ){
            inspectWindow(
                startMs,
                duration
            );
        }

        // Include the final possible window.

        inspectWindow(
            lastMs-durationMs,
            duration
        );
    }

    // Also inspect the original sustained efforts.

    for(const effort of activity.efforts){
        if(
            !Number.isFinite(effort.startElapsedMs) ||
            !Number.isFinite(effort.endElapsedMs) ||
            Math.abs(
                (effort.endElapsedMs-effort.startElapsedMs)/1000-
                effort.durationSeconds
            )>1
        ){
            continue;
        }

        inspectWindow(
            effort.startElapsedMs,
            effort.durationSeconds
        );
    }

    return result;
}


// Median helper

function median(values:number[]){
    const sorted=[...values].sort(
        (a,b)=>a-b
    );

    const middle=Math.floor(sorted.length/2);

    return sorted.length%2===0
        ?(sorted[middle-1]+sorted[middle])/2
        :sorted[middle];
}


// Build recent effort-adjusted calibration

export function buildEffortCalibration(
    activities:CalibrationActivity[],
    now:Date=new Date()
):CalibrationResult{
    const recentStart=
        now.getTime()-28*24*60*60*1000;

    const recent=new Map<
        string,
        CalibrationActivity
    >();

    for(const activity of activities){
        const startedAt=new Date(
            activity.startedAt
        ).getTime();

        if(
            !Number.isFinite(startedAt) ||
            startedAt<recentStart ||
            startedAt>now.getTime()
        ){
            continue;
        }

        if(!recent.has(activity.activityId)){
            recent.set(activity.activityId,activity);
        }
    }

    const evidence:CalibratedEffort[]=[];

    for(const activity of recent.values()){
        const search=scanCalibrationWindows(
            activity
        );

        if(search.bestEffort!==null){
            evidence.push(search.bestEffort);
        }
    }

    const result:CalibrationResult={
        status:"insufficient_data",

        estimatedCapacity:null,

        activitiesAnalysed:recent.size,

        qualifyingActivities:evidence.length,

        evidence,
    };

    if(evidence.length<3){
        return result;
    }

    result.estimatedCapacity=median(
        evidence.map(
            effort=>effort.estimatedCapacity
        )
    );

    result.status="available";

    return result;
}