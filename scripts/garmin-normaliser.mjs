import{ extractGarminPerformance } from "./garmin-metadata.mjs";

function numberOrNull(value){
    return typeof value==="number" && Number.isFinite(value)
        ?value
        :null;
}

function fitDate(value){
    if(value instanceof Date && Number.isFinite(value.getTime())){
        return value;
    }

    if(typeof value==="number"){
        return new Date(value*1000+631065600000);
    }

    throw new Error("Invalid FIT timestamp.");
}

function elapsedMilliseconds(timestamp,startTime){
    const elapsed=fitDate(timestamp).getTime()-startTime.getTime();

    if(!Number.isFinite(elapsed) || elapsed<0){
        throw new Error("Invalid activity timestamp offset.");
    }

    return Math.round(elapsed);
}

function runningCadence(cadence,fractionalCadence){
    const value=numberOrNull(cadence);

    if(value===null){
        return null;
    }

    return (value+(numberOrNull(fractionalCadence)??0))*2;
}

function semicirclesToDegrees(value){
    if(numberOrNull(value)===null){
        return null;
    }

    return value*180/Math.pow(2,31);
}

function coordinates(record){
    const latitude=semicirclesToDegrees(record.positionLat);

    const longitude=semicirclesToDegrees(record.positionLong);

    if(
        latitude===null ||
        longitude===null ||
        Math.abs(latitude)>90 ||
        Math.abs(longitude)>180
    ){
        return {
            latitude:null,
            longitude:null,
        };
    }

    return {
        latitude,
        longitude,
    };
}

export function normaliseActivity(activity,messages){
    const sessions=messages.sessionMesgs??[];
    const records=messages.recordMesgs??[];
    const laps=messages.lapMesgs??[];

    if(sessions.length!==1){
        throw new Error("Expected one FIT activity session.");
    }

    if(!activity.activityId){
        throw new Error("Garmin activity ID is missing.");
    }

    const session=sessions[0];

    if(session.sport!=="running"){
        throw new Error("Only running activities are supported.");
    }

    const startTime=fitDate(session.startTime);

    // Activity summary

    const activityRow={
        source:"garmin",

        source_activity_id:String(activity.activityId),

        name:activity.activityName??"Running activity",

        sport:"running",

        activity_type:activity.activityType?.typeKey??null,

        started_at:startTime.toISOString(),

        distance_m:numberOrNull(session.totalDistance),

        elapsed_time_seconds:numberOrNull(
            session.totalElapsedTime
        ),

        timer_time_seconds:numberOrNull(
            session.totalTimerTime
        ),

        moving_time_seconds:numberOrNull(
            activity.movingDuration
        ),

        average_speed_mps:numberOrNull(
            session.enhancedAvgSpeed??session.avgSpeed
        ),

        max_speed_mps:numberOrNull(
            session.enhancedMaxSpeed??session.maxSpeed
        ),

        average_heart_rate_bpm:numberOrNull(
            session.avgHeartRate
        ),

        max_heart_rate_bpm:numberOrNull(
            session.maxHeartRate
        ),

        average_cadence_spm:numberOrNull(
            activity.averageRunningCadenceInStepsPerMinute
        )??runningCadence(
            session.avgRunningCadence??session.avgCadence,
            session.avgFractionalCadence
        ),

        max_cadence_spm:numberOrNull(
            activity.maxRunningCadenceInStepsPerMinute
        )??runningCadence(
            session.maxRunningCadence??session.maxCadence,
            session.maxFractionalCadence
        ),

        elevation_gain_m:numberOrNull(session.totalAscent),

        elevation_loss_m:numberOrNull(session.totalDescent),

        calories:numberOrNull(session.totalCalories),

        average_power_w:numberOrNull(session.avgPower),

        max_power_w:numberOrNull(session.maxPower),

        average_temperature_c:numberOrNull(
            session.avgTemperature
        ),

        source_metadata:{
            fit_record_count:records.length,
            fit_lap_count:laps.length,

            garmin_performance:extractGarminPerformance(
                activity,
                messages
            ),
        },
    };

    // Individual laps

    const lapRows=laps.map((lap,index)=>({
        lap_number:index+1,

        source_lap_type:lap.lapTrigger??null,

        source_workout_step_index:null,

        start_offset_seconds:elapsedMilliseconds(
            lap.startTime,
            startTime
        )/1000,

        distance_m:numberOrNull(lap.totalDistance),

        elapsed_time_seconds:numberOrNull(
            lap.totalElapsedTime
        ),

        timer_time_seconds:numberOrNull(
            lap.totalTimerTime
        ),

        average_speed_mps:numberOrNull(
            lap.enhancedAvgSpeed??lap.avgSpeed
        ),

        max_speed_mps:numberOrNull(
            lap.enhancedMaxSpeed??lap.maxSpeed
        ),

        average_heart_rate_bpm:numberOrNull(
            lap.avgHeartRate
        ),

        max_heart_rate_bpm:numberOrNull(
            lap.maxHeartRate
        ),

        average_cadence_spm:runningCadence(
            lap.avgRunningCadence??lap.avgCadence,
            lap.avgFractionalCadence
        ),

        elevation_gain_m:numberOrNull(lap.totalAscent),

        elevation_loss_m:numberOrNull(lap.totalDescent),

        average_power_w:numberOrNull(lap.avgPower),
    }));

    // Individual activity measurements

    const sampleRows=records.map((record,index)=>({
        sample_index:index,

        elapsed_milliseconds:elapsedMilliseconds(
            record.timestamp,
            startTime
        ),

        distance_m:numberOrNull(record.distance),

        speed_mps:numberOrNull(
            record.enhancedSpeed??record.speed
        ),

        heart_rate_bpm:numberOrNull(record.heartRate),

        cadence_spm:runningCadence(
            record.cadence,
            record.fractionalCadence
        ),

        altitude_m:numberOrNull(
            record.enhancedAltitude??record.altitude
        ),

        power_w:numberOrNull(record.power),

        temperature_c:numberOrNull(record.temperature),

        ...coordinates(record),
    }));

    return {
        activity:activityRow,
        laps:lapRows,
        samples:sampleRows,
    };
}