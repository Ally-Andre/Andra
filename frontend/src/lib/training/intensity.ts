export type IntensityClassification=
    |"low_zone_dominant"
    |"middle_zone_dominant"
    |"high_zone_dominant"
    |"mixed"
    |"unknown";

export type IntensityStatus=
    |"available"
    |"insufficient_data"
    |"inconsistent_data";

export interface IntensityActivity{
    id:string;
    timer_time_seconds:number|null;
    average_heart_rate_bpm:number|null;
    source_metadata:unknown;
}

export interface IntensityAnalysis{
    activityId:string;

    status:IntensityStatus;

    classification:IntensityClassification;

    zoneSeconds:number[]|null;

    totalZoneSeconds:number|null;

    zoneCoverage:number|null;

    lowZoneFraction:number|null;

    middleZoneFraction:number|null;

    highZoneFraction:number|null;

    garminVo2Max:number|null;

    recordedMaxHeartRate:number|null;

    recordedRestingHeartRate:number|null;

    heartRateReserveFraction:number|null;

    message:string;
}


// Validate metadata

function asRecord(value:unknown){
    if(
        value===null ||
        typeof value!=="object" ||
        Array.isArray(value)
    ){
        return null;
    }

    return value as Record<string,unknown>;
}

function validNumber(
    value:unknown,
    minimum=0
){
    return (
        typeof value==="number" &&
        Number.isFinite(value) &&
        value>=minimum
    )
        ?value
        :null;
}


// Retrieve Garmin performance metadata

function getPerformanceMetadata(metadata:unknown){
    const source=asRecord(metadata);

    return asRecord(
        source?.garmin_performance
    );
}


// Retrieve valid five-zone durations

function getZoneDurations(value:unknown){
    if(
        !Array.isArray(value) ||
        value.length!==5
    ){
        return null;
    }

    const zones:number[]=[];

    for(const item of value){
        const seconds=validNumber(item);

        if(seconds===null){
            return null;
        }

        zones.push(seconds);
    }

    return zones;
}


// Retrieve recorded maximum heart rate
// Only use the value if FIT records agree.

function getRecordedMaxHeartRate(value:unknown){
    if(!Array.isArray(value)){
        return null;
    }

    const values=new Set<number>();

    for(const item of value){
        const record=asRecord(item);

        const maxHeartRate=validNumber(
            record?.max_heart_rate_bpm,
            1
        );

        if(maxHeartRate!==null){
            values.add(maxHeartRate);
        }
    }

    if(values.size!==1){
        return null;
    }

    return [...values][0];
}


// Calculate heart rate reserve fraction
// Relative to recorded device settings.

function calculateHeartRateReserve(
    averageHeartRate:number|null,
    restingHeartRate:number|null,
    maxHeartRate:number|null
){
    if(
        averageHeartRate===null ||
        restingHeartRate===null ||
        maxHeartRate===null ||
        !Number.isFinite(averageHeartRate) ||
        maxHeartRate<=restingHeartRate ||
        averageHeartRate<restingHeartRate ||
        averageHeartRate>maxHeartRate
    ){
        return null;
    }

    return (
        (averageHeartRate-restingHeartRate)/
        (maxHeartRate-restingHeartRate)
    );
}


// Classify the dominant zone distribution.
//
// The 60% dominance threshold is an initial
// application heuristic, not a physiological
// threshold or workout classification.

function classifyDistribution(
    low:number,
    middle:number,
    high:number
):IntensityClassification{
    const dominanceThreshold=0.60;

    if(low>=dominanceThreshold){
        return "low_zone_dominant";
    }

    if(middle>=dominanceThreshold){
        return "middle_zone_dominant";
    }

    if(high>=dominanceThreshold){
        return "high_zone_dominant";
    }

    return "mixed";
}


// Analyse recorded activity intensity

export function analyseActivityIntensity(
    activity:IntensityActivity
):IntensityAnalysis{
    const metadata=getPerformanceMetadata(
        activity.source_metadata
    );

    const garminVo2Max=validNumber(
        metadata?.garmin_vo2_max,
        1
    );

    const recordedRestingHeartRate=validNumber(
        metadata?.fit_resting_heart_rate_bpm,
        1
    );

    const recordedMaxHeartRate=getRecordedMaxHeartRate(
        metadata?.fit_hr_zone_records
    );

    const heartRateReserveFraction=
        calculateHeartRateReserve(
            activity.average_heart_rate_bpm,
            recordedRestingHeartRate,
            recordedMaxHeartRate
        );

    const result:IntensityAnalysis={
        activityId:activity.id,

        status:"insufficient_data",

        classification:"unknown",

        zoneSeconds:null,

        totalZoneSeconds:null,

        zoneCoverage:null,

        lowZoneFraction:null,

        middleZoneFraction:null,

        highZoneFraction:null,

        garminVo2Max,

        recordedMaxHeartRate,

        recordedRestingHeartRate,

        heartRateReserveFraction,

        message:"Insufficient heart rate zone data.",
    };


    // Validate the recorded zone durations

    const zones=getZoneDurations(
        metadata?.garmin_hr_zone_seconds
    );

    if(zones===null){
        return result;
    }

    result.zoneSeconds=zones;

    const totalZoneSeconds=zones.reduce(
        (total,seconds)=>total+seconds,
        0
    );

    result.totalZoneSeconds=totalZoneSeconds;

    if(
        !Number.isFinite(totalZoneSeconds) ||
        totalZoneSeconds<=0
    ){
        result.message="No recorded time in heart rate zones.";

        return result;
    }


    // Calculate distribution of recorded zone time

    const lowZoneFraction=
        (zones[0]+zones[1])/totalZoneSeconds;

    const middleZoneFraction=
        zones[2]/totalZoneSeconds;

    const highZoneFraction=
        (zones[3]+zones[4])/totalZoneSeconds;

    result.lowZoneFraction=lowZoneFraction;
    result.middleZoneFraction=middleZoneFraction;
    result.highZoneFraction=highZoneFraction;


    // Verify coverage against activity timer duration

    const timerSeconds=validNumber(
        activity.timer_time_seconds,
        1
    );

    if(timerSeconds===null){
        result.message=
            "Activity duration unavailable for coverage verification.";

        return result;
    }

    const coverage=totalZoneSeconds/timerSeconds;

    result.zoneCoverage=coverage;


    // Allow a small tolerance for differences
    // between recorded timer and zone durations.

    if(coverage>1.05){
        result.status="inconsistent_data";

        result.message=
            "Recorded heart rate zone duration exceeds activity duration.";

        return result;
    }


    // Require at least 80% timer coverage before
    // classifying the dominant zone distribution.

    if(coverage<0.80){
        result.message=
            "Insufficient heart rate zone coverage.";

        return result;
    }


    // Classify observed intensity

    result.classification=classifyDistribution(
        lowZoneFraction,
        middleZoneFraction,
        highZoneFraction
    );

    result.status="available";

    result.message=
        "Recorded training intensity analysed successfully.";

    return result;
}