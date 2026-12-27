export interface EffortSample{
    elapsed_milliseconds:number|null;
    distance_m:number|null;
    heart_rate_bpm:number|null;
}


export interface SustainedEffort{
    durationSeconds:number;

    startElapsedMs:number;
    endElapsedMs:number;

    distanceM:number;

    averageSpeedMps:number;
    paceSecondsPerKm:number;

    averageHeartRate:number|null;
    heartRateCoverage:number;
}


interface SamplePoint{
    time:number;
    distance:number;
    heartRate:number|null;
}


export const effortDurations=[
    180,
    300,
    600,
    1200,
    1800,
    3600,
] as const;


// Initial data quality safeguards

const maximumGapMs=30000;

const maximumSpeedMps=12;

const minimumHeartRateCoverage=0.8;


// Validate numeric measurements

function validNumber(
    value:number|null
):value is number{
    return (
        typeof value==="number"&&
        Number.isFinite(value)
    );
}


// Separate continuous recording sections
// without joining across recording gaps

function buildSegments(
    samples:EffortSample[]
):SamplePoint[][]{
    const segments:SamplePoint[][]=[];

    let current:SamplePoint[]=[];


    function finishSegment(){
        if(current.length>=2){
            segments.push(current);
        }

        current=[];
    }


    for(const sample of samples){
        if(
            !validNumber(sample.elapsed_milliseconds)||
            !validNumber(sample.distance_m)||
            sample.elapsed_milliseconds<0||
            sample.distance_m<0
        ){
            finishSegment();

            continue;
        }


        const point:SamplePoint={
            time:sample.elapsed_milliseconds,

            distance:sample.distance_m,

            heartRate:
                validNumber(sample.heart_rate_bpm)&&
                sample.heart_rate_bpm>0
                    ?sample.heart_rate_bpm
                    :null,
        };

        const previous=current[current.length-1];


        if(previous){
            const timeDifference=
                point.time-previous.time;

            const distanceDifference=
                point.distance-previous.distance;

            const speed=timeDifference>0
                ?distanceDifference/(timeDifference/1000)
                :null;


            // Do not interpolate through unreliable data

            if(
                timeDifference<=0||
                timeDifference>maximumGapMs||
                distanceDifference<0||
                speed===null||
                speed>maximumSpeedMps
            ){
                finishSegment();
            }
        }

        current.push(point);
    }

    finishSegment();

    return segments;
}


// Interpolate cumulative distance between samples

function distanceAt(
    points:SamplePoint[],
    time:number
):number{
    let left=0;

    let right=points.length-1;


    // Binary search

    while(left<right){
        const midpoint=Math.floor(
            (left+right)/2
        );

        if(points[midpoint].time<time){
            left=midpoint+1;
        }
        else{
            right=midpoint;
        }
    }


    const after=points[left];

    if(after.time===time||left===0){
        return after.distance;
    }

    const before=points[left-1];

    const fraction=
        (time-before.time)/
        (after.time-before.time);

    return before.distance+
        fraction*(after.distance-before.distance);
}


// Calculate time-weighted heart rate over an effort

function summariseHeartRate(
    points:SamplePoint[],
    start:number,
    end:number
){
    let weightedHeartRate=0;

    let coveredTime=0;


    for(let index=1;index<points.length;index++){
        const before=points[index-1];

        const after=points[index];

        const overlapStart=Math.max(
            start,
            before.time
        );

        const overlapEnd=Math.min(
            end,
            after.time
        );

        if(overlapEnd<=overlapStart){
            continue;
        }

        if(
            before.heartRate===null||
            after.heartRate===null
        ){
            continue;
        }

        const interval=after.time-before.time;

        const heartRateChange=
            after.heartRate-before.heartRate;

        const startFraction=
            (overlapStart-before.time)/interval;

        const endFraction=
            (overlapEnd-before.time)/interval;

        const startHR=
            before.heartRate+
            heartRateChange*startFraction;

        const endHR=
            before.heartRate+
            heartRateChange*endFraction;

        const overlap=overlapEnd-overlapStart;

        weightedHeartRate+=
            (startHR+endHR)/2*overlap;

        coveredTime+=overlap;
    }


    const coverage=coveredTime/(end-start);

    return {
        averageHeartRate:
            coverage>=minimumHeartRateCoverage&&
            coveredTime>0
                ?Math.round(
                    weightedHeartRate/coveredTime
                )
                :null,

        heartRateCoverage:coverage,
    };
}


// Find the fastest observed sustained effort
// for a specific duration

function findBestEffort(
    segments:SamplePoint[][],
    durationSeconds:number
):SustainedEffort|null{
    const durationMs=durationSeconds*1000;

    let bestDistance=0;

    let bestStart=0;

    let bestSegment:SamplePoint[]|null=null;


    for(const segment of segments){
        const first=segment[0];

        const last=segment[segment.length-1];

        if(last.time-first.time<durationMs){
            continue;
        }


        // Evaluate windows aligned to both
        // sample starts and sample ends

        for(const point of segment){
            const possibleStarts=[
                point.time,
                point.time-durationMs,
            ];


            for(const start of possibleStarts){
                const end=start+durationMs;

                if(
                    start<first.time||
                    end>last.time
                ){
                    continue;
                }

                const distance=
                    distanceAt(segment,end)-
                    distanceAt(segment,start);


                if(distance>bestDistance){
                    bestDistance=distance;

                    bestStart=start;

                    bestSegment=segment;
                }
            }
        }
    }


    if(!bestSegment||bestDistance<=0){
        return null;
    }

    const end=bestStart+durationMs;

    const heartRate=summariseHeartRate(
        bestSegment,
        bestStart,
        end
    );


    return {
        durationSeconds,

        startElapsedMs:bestStart,

        endElapsedMs:end,

        distanceM:bestDistance,

        averageSpeedMps:
            bestDistance/durationSeconds,

        paceSecondsPerKm:
            durationSeconds/(bestDistance/1000),

        averageHeartRate:
            heartRate.averageHeartRate,

        heartRateCoverage:
            heartRate.heartRateCoverage,
    };
}


// Extract sustained efforts from an activity

export function extractSustainedEfforts(
    samples:EffortSample[],
    durations:readonly number[]=effortDurations
):SustainedEffort[]{
    const segments=buildSegments(samples);

    const efforts:SustainedEffort[]=[];

    const uniqueDurations=new Set(durations);


    for(const duration of uniqueDurations){
        if(
            !Number.isFinite(duration)||
            duration<=0
        ){
            continue;
        }

        const effort=findBestEffort(
            segments,
            duration
        );

        if(effort){
            efforts.push(effort);
        }
    }

    return efforts;
}