import test from "node:test";
import assert from "node:assert/strict";

import{
    assessWorkoutDuration,
    analyseWorkoutExecution,
} from "../frontend/src/lib/training/execution.ts";


function workout(overrides={}){

    return{
        planned_duration_seconds:1800,
        ...overrides,
    };
}


function activity(overrides={}){

    return{
        distance_m:5000,
        timer_time_seconds:1800,
        moving_time_seconds:1750,
        elapsed_time_seconds:1900,
        average_heart_rate_bpm:160,
        max_heart_rate_bpm:180,
        ...overrides,
    };
}


test("Calculates timer pace",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity()
    );

    assert.equal(
        result.timerPaceSecondsPerKm,
        360
    );
});


test("Calculates moving pace",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity()
    );

    assert.equal(
        result.movingPaceSecondsPerKm,
        350
    );
});


test("Calculates elapsed pace independently",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity()
    );

    assert.equal(
        result.elapsedPaceSecondsPerKm,
        380
    );
});


test("Identifies an on-target duration",()=>{

    const result=assessWorkoutDuration(
        1800,
        1850
    );

    assert.equal(
        result.classification,
        "on_target"
    );
});


test("Identifies below-target duration",()=>{

    const result=assessWorkoutDuration(
        1800,
        1400
    );

    assert.equal(
        result.classification,
        "below_target"
    );
});


test("Identifies above-target duration",()=>{

    const result=assessWorkoutDuration(
        1800,
        2200
    );

    assert.equal(
        result.classification,
        "above_target"
    );
});


test("Calculates duration adherence",()=>{

    const result=assessWorkoutDuration(
        1800,
        1980
    );

    assert.equal(
        Math.round(result.adherencePercent),
        110
    );
});


test("Includes duration tolerance boundaries",()=>{

    assert.equal(
        assessWorkoutDuration(
            1800,
            1620
        ).classification,
        "on_target"
    );

    assert.equal(
        assessWorkoutDuration(
            1800,
            1980
        ).classification,
        "on_target"
    );
});


test("Uses timer time for duration assessment",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            timer_time_seconds:1800,
            moving_time_seconds:1500,
            elapsed_time_seconds:2400,
        })
    );

    assert.equal(
        result.duration.actualSeconds,
        1800
    );

    assert.equal(
        result.duration.adherencePercent,
        100
    );
});


test("Supports distance-only workouts",()=>{

    const result=analyseWorkoutExecution(
        workout({
            planned_duration_seconds:null,
        }),
        activity()
    );

    assert.equal(
        result.duration,
        null
    );

    assert.equal(
        result.timerPaceSecondsPerKm,
        360
    );
});


test("Does not substitute missing timer time",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            timer_time_seconds:null,
        })
    );

    assert.equal(
        result.duration,
        null
    );

    assert.equal(
        result.timerPaceSecondsPerKm,
        null
    );

    assert.equal(
        result.elapsedPaceSecondsPerKm,
        380
    );

    assert.ok(
        result.warnings.length>0
    );
});


test("Handles missing distance measurements",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            distance_m:null,
        })
    );

    assert.equal(
        result.timerPaceSecondsPerKm,
        null
    );

    assert.equal(
        result.movingPaceSecondsPerKm,
        null
    );

    assert.equal(
        result.elapsedPaceSecondsPerKm,
        null
    );
});


test("Rejects invalid numeric measurements",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            distance_m:0,
            timer_time_seconds:-100,
            moving_time_seconds:NaN,
            average_heart_rate_bpm:Infinity,
        })
    );

    assert.equal(
        result.timerSeconds,
        null
    );

    assert.equal(
        result.movingSeconds,
        null
    );

    assert.equal(
        result.averageHeartRateBpm,
        null
    );
});


test("Rejects inconsistent timer duration",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            timer_time_seconds:2200,
            elapsed_time_seconds:1900,
        })
    );

    assert.equal(
        result.timerSeconds,
        null
    );

    assert.equal(
        result.duration,
        null
    );

    assert.ok(
        result.warnings.includes(
            "Timer duration exceeds elapsed duration."
        )
    );
});


test("Rejects inconsistent moving duration",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            moving_time_seconds:2100,
            elapsed_time_seconds:1900,
        })
    );

    assert.equal(
        result.movingSeconds,
        null
    );
});


test("Preserves recorded heart rate evidence",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity()
    );

    assert.equal(
        result.averageHeartRateBpm,
        160
    );

    assert.equal(
        result.maxHeartRateBpm,
        180
    );
});


test("Handles missing heart rate data",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            average_heart_rate_bpm:null,
            max_heart_rate_bpm:null,
        })
    );

    assert.equal(
        result.averageHeartRateBpm,
        null
    );

    assert.equal(
        result.maxHeartRateBpm,
        null
    );
});


test("Rejects inconsistent heart rate measurements",()=>{

    const result=analyseWorkoutExecution(
        workout(),
        activity({
            average_heart_rate_bpm:190,
            max_heart_rate_bpm:180,
        })
    );

    assert.equal(
        result.averageHeartRateBpm,
        null
    );

    assert.equal(
        result.maxHeartRateBpm,
        null
    );
});


test("Does not mutate workout or activity data",()=>{

    const planned=workout();

    const recorded=activity();

    const originalWorkout=structuredClone(
        planned
    );

    const originalActivity=structuredClone(
        recorded
    );

    analyseWorkoutExecution(
        planned,
        recorded
    );

    assert.deepEqual(
        planned,
        originalWorkout
    );

    assert.deepEqual(
        recorded,
        originalActivity
    );
});