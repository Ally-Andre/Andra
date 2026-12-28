export interface ExecutionWorkout{
    planned_duration_seconds:number|null;
}

export interface ExecutionActivity{
    distance_m:number|null;
    timer_time_seconds:number|null;
    moving_time_seconds:number|null;
    elapsed_time_seconds:number|null;
    average_heart_rate_bpm:number|null;
    max_heart_rate_bpm:number|null;
}

export type DurationClassification=
    |"below_target"
    |"on_target"
    |"above_target";

export interface DurationAssessment{
    plannedSeconds:number;
    actualSeconds:number;
    differenceSeconds:number;
    adherencePercent:number;
    classification:DurationClassification;
}

export interface ExecutionAnalysis{
    timerSeconds:number|null;
    movingSeconds:number|null;
    elapsedSeconds:number|null;

    timerPaceSecondsPerKm:number|null;
    movingPaceSecondsPerKm:number|null;
    elapsedPaceSecondsPerKm:number|null;

    averageHeartRateBpm:number|null;
    maxHeartRateBpm:number|null;

    duration:DurationAssessment|null;

    warnings:string[];
}


function positiveNumber(
    value:number|null
):value is number{

    return(
        typeof value==="number" &&
        Number.isFinite(value) &&
        value>0
    );
}


function validNumber(
    value:number|null
):number|null{

    return positiveNumber(value)
        ?value
        :null;
}


// Calculate pace using an explicitly identified time basis.

function calculatePace(
    seconds:number|null,
    distanceM:number|null
):number|null{

    if(
        !positiveNumber(seconds) ||
        !positiveNumber(distanceM)
    ){
        return null;
    }

    return seconds/(distanceM/1000);
}


// Evaluate planned duration using timer time.

export function assessWorkoutDuration(
    plannedSeconds:number|null,
    actualSeconds:number|null
):DurationAssessment|null{

    if(
        !positiveNumber(plannedSeconds) ||
        !positiveNumber(actualSeconds)
    ){
        return null;
    }

    const differenceSeconds=
        actualSeconds-plannedSeconds;

    const adherencePercent=
        actualSeconds/plannedSeconds*100;

    const toleranceSeconds=
        plannedSeconds*0.1;

    let classification:DurationClassification=
        "on_target";

    if(differenceSeconds< -toleranceSeconds){
        classification="below_target";
    }

    if(differenceSeconds>toleranceSeconds){
        classification="above_target";
    }

    return{
        plannedSeconds,
        actualSeconds,
        differenceSeconds,
        adherencePercent,
        classification,
    };
}


// Analyse the recorded execution of a workout.

export function analyseWorkoutExecution(
    workout:ExecutionWorkout,
    activity:ExecutionActivity
):ExecutionAnalysis{

    const warnings:string[]=[];

    let timerSeconds=validNumber(
        activity.timer_time_seconds
    );

    let movingSeconds=validNumber(
        activity.moving_time_seconds
    );

    const elapsedSeconds=validNumber(
        activity.elapsed_time_seconds
    );


    // Reject inconsistent timing measurements.

    if(
        timerSeconds!==null &&
        elapsedSeconds!==null &&
        timerSeconds>elapsedSeconds+1
    ){
        warnings.push(
            "Timer duration exceeds elapsed duration."
        );

        timerSeconds=null;
    }

    if(
        movingSeconds!==null &&
        elapsedSeconds!==null &&
        movingSeconds>elapsedSeconds+1
    ){
        warnings.push(
            "Moving duration exceeds elapsed duration."
        );

        movingSeconds=null;
    }


    // Calculate recorded paces independently.

    const timerPaceSecondsPerKm=calculatePace(
        timerSeconds,
        activity.distance_m
    );

    const movingPaceSecondsPerKm=calculatePace(
        movingSeconds,
        activity.distance_m
    );

    const elapsedPaceSecondsPerKm=calculatePace(
        elapsedSeconds,
        activity.distance_m
    );


    // Preserve heart rate observations.
    // Do not infer workout intensity or effort from
    // average heart rate alone.

    let averageHeartRateBpm=validNumber(
        activity.average_heart_rate_bpm
    );

    let maxHeartRateBpm=validNumber(
        activity.max_heart_rate_bpm
    );

    if(
        averageHeartRateBpm!==null &&
        maxHeartRateBpm!==null &&
        averageHeartRateBpm>maxHeartRateBpm
    ){
        warnings.push(
            "Average heart rate exceeds recorded maximum."
        );

        averageHeartRateBpm=null;
        maxHeartRateBpm=null;
    }


    // Missing timer time must not silently be
    // replaced with elapsed or moving time.

    if(
        positiveNumber(
            workout.planned_duration_seconds
        ) &&
        timerSeconds===null
    ){
        warnings.push(
            "Insufficient timer data to assess planned duration."
        );
    }


    const duration=assessWorkoutDuration(
        workout.planned_duration_seconds,
        timerSeconds
    );


    return{
        timerSeconds,
        movingSeconds,
        elapsedSeconds,

        timerPaceSecondsPerKm,
        movingPaceSecondsPerKm,
        elapsedPaceSecondsPerKm,

        averageHeartRateBpm,
        maxHeartRateBpm,

        duration,

        warnings,
    };
}