import{ test } from "node:test";
import assert from "node:assert/strict";

import{
    analyseActivityIntensity,
} from "../frontend/src/lib/training/intensity.ts";


function createActivity(
    zones,
    overrides={}
){
    return {
        id:"example-activity",

        timer_time_seconds:1000,

        average_heart_rate_bpm:170,

        source_metadata:{
            garmin_performance:{
                garmin_vo2_max:40,

                garmin_hr_zone_seconds:zones,

                fit_resting_heart_rate_bpm:70,

                fit_hr_zone_records:[
                    {
                        max_heart_rate_bpm:210,
                    },
                ],
            },
        },

        ...overrides,
    };
}


// Low-zone dominant activity

test("Identifies low-zone dominant activity",()=>{
    const activity=createActivity([
        200,
        500,
        200,
        100,
        0,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(result.status,"available");

    assert.equal(
        result.classification,
        "low_zone_dominant"
    );

    assert.equal(result.lowZoneFraction,0.7);
});


// Middle-zone dominant activity

test("Identifies middle-zone dominant activity",()=>{
    const activity=createActivity([
        50,
        100,
        700,
        100,
        50,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.classification,
        "middle_zone_dominant"
    );
});


// High-zone dominant activity

test("Identifies high-zone dominant activity",()=>{
    const activity=createActivity([
        20,
        80,
        100,
        300,
        500,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.classification,
        "high_zone_dominant"
    );

    assert.equal(result.highZoneFraction,0.8);
});


// Mixed intensity

test("Handles mixed zone distributions",()=>{
    const activity=createActivity([
        100,
        200,
        300,
        200,
        200,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.classification,
        "mixed"
    );
});


// Missing metadata

test("Handles missing Garmin metadata",()=>{
    const activity=createActivity(
        [],
        {
            source_metadata:{},
        }
    );

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.status,
        "insufficient_data"
    );

    assert.equal(result.classification,"unknown");

    assert.equal(result.garminVo2Max,null);
});


// Missing zone durations

test("Does not treat missing zones as zero",()=>{
    const activity=createActivity([
        0,
        null,
        300,
        200,
        200,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


// Insufficient coverage

test("Rejects insufficient zone coverage",()=>{
    const activity=createActivity([
        10,
        20,
        30,
        40,
        100,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.status,
        "insufficient_data"
    );

    assert.equal(result.zoneCoverage,0.2);

    assert.equal(result.classification,"unknown");
});


// Inconsistent coverage

test("Rejects inconsistent zone durations",()=>{
    const activity=createActivity([
        100,
        200,
        300,
        400,
        500,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.status,
        "inconsistent_data"
    );

    assert.equal(result.classification,"unknown");
});


// Recorded heart rate reserve

test("Calculates recorded heart rate reserve fraction",()=>{
    const activity=createActivity([
        100,
        200,
        300,
        200,
        200,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(result.recordedMaxHeartRate,210);

    assert.equal(result.recordedRestingHeartRate,70);

    assert.ok(
        Math.abs(
            result.heartRateReserveFraction-
            100/140
        )<0.000001
    );
});


// Garmin VO2 max metadata

test("Preserves Garmin VO2 max independently",()=>{
    const activity=createActivity([
        100,
        200,
        300,
        200,
        200,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(result.garminVo2Max,40);
});


// Negative zone durations

test("Rejects invalid negative zone durations",()=>{
    const activity=createActivity([
        -100,
        200,
        300,
        200,
        200,
    ]);

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


// Conflicting maximum heart rate settings

test("Rejects conflicting recorded maximum heart rates",()=>{
    const activity=createActivity(
        [],
        {
            source_metadata:{
                garmin_performance:{
                    fit_resting_heart_rate_bpm:70,

                    fit_hr_zone_records:[
                        {
                            max_heart_rate_bpm:210,
                        },
                        {
                            max_heart_rate_bpm:200,
                        },
                    ],
                },
            },
        }
    );

    const result=analyseActivityIntensity(activity);

    assert.equal(
        result.recordedMaxHeartRate,
        null
    );

    assert.equal(
        result.heartRateReserveFraction,
        null
    );
});