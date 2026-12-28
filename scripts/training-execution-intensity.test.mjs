import test from "node:test";
import assert from "node:assert/strict";

import{
    reviewWorkoutIntensity,
} from "../frontend/src/lib/training/execution-intensity.ts";

import{
    analyseActivityIntensity,
} from "../frontend/src/lib/training/intensity.ts";


function intensity(zones,timer=1000){

    return analyseActivityIntensity({
        id:"activity-1",

        timer_time_seconds:timer,

        average_heart_rate_bpm:null,

        source_metadata:{
            garmin_performance:{
                garmin_hr_zone_seconds:zones,
            },
        },
    });
}


test("Identifies low-zone easy running",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([100,650,150,70,30])
    );

    assert.equal(
        result.status,
        "low_zone_observation"
    );
});


test("Flags high-zone easy running for review",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([10,40,100,400,450])
    );

    assert.equal(
        result.status,
        "review_recommended"
    );
});


test("Flags high-zone recovery running for review",()=>{

    const result=reviewWorkoutIntensity(
        "recovery",
        intensity([50,100,100,350,400])
    );

    assert.equal(
        result.status,
        "review_recommended"
    );
});


test("Does not infer adherence from mixed intensity",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([150,200,300,150,200])
    );

    assert.equal(
        result.status,
        "recorded_only"
    );
});


test("Does not infer adherence from middle-zone dominance",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([50,100,650,100,100])
    );

    assert.equal(
        result.status,
        "recorded_only"
    );
});


test("Does not penalise high-zone intervals",()=>{

    const result=reviewWorkoutIntensity(
        "intervals",
        intensity([10,40,100,400,450])
    );

    assert.equal(
        result.status,
        "recorded_only"
    );
});


test("Does not infer long-run intensity targets",()=>{

    const result=reviewWorkoutIntensity(
        "long",
        intensity([10,40,100,400,450])
    );

    assert.equal(
        result.status,
        "recorded_only"
    );
});


test("Rejects insufficient zone coverage",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([10,10,20,100,200])
    );

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


test("Rejects inconsistent zone durations",()=>{

    const result=reviewWorkoutIntensity(
        "easy",
        intensity([100,200,300,400,500])
    );

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


test("Handles missing intensity metadata",()=>{

    const analysis=analyseActivityIntensity({
        id:"activity-1",
        timer_time_seconds:1000,
        average_heart_rate_bpm:180,
        source_metadata:{},
    });

    const result=reviewWorkoutIntensity(
        "easy",
        analysis
    );

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


test("Does not mutate intensity analysis",()=>{

    const analysis=intensity(
        [100,650,150,70,30]
    );

    const original=structuredClone(analysis);

    reviewWorkoutIntensity(
        "easy",
        analysis
    );

    assert.deepEqual(
        analysis,
        original
    );
});