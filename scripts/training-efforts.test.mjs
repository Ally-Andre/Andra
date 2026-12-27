import test from "node:test";
import assert from "node:assert/strict";

import{
    extractSustainedEfforts,
} from "../frontend/src/lib/training/efforts.ts";


// Generate synthetic running samples

function createSamples(
    durationSeconds,
    speed,
    heartRate=150
){
    return Array.from(
        {
            length:Math.floor(
                durationSeconds/10
            )+1,
        },
        (_,index)=>({
            elapsed_milliseconds:index*10000,

            distance_m:index*10*speed,

            heart_rate_bpm:heartRate,
        })
    );
}


test("Calculates sustained running speed",()=>{
    const samples=createSamples(
        600,
        3
    );

    const efforts=extractSustainedEfforts(
        samples,
        [300]
    );

    assert.equal(efforts.length,1);

    assert.equal(efforts[0].distanceM,900);

    assert.equal(efforts[0].averageSpeedMps,3);

    assert.ok(
        Math.abs(
            efforts[0].paceSecondsPerKm-
            333.333
        )<0.01
    );
});


test("Extracts multiple sustained durations",()=>{
    const samples=createSamples(
        1800,
        3
    );

    const efforts=extractSustainedEfforts(samples);

    assert.deepEqual(
        efforts.map(
            effort=>effort.durationSeconds
        ),
        [180,300,600,1200,1800]
    );
});


test("Identifies the fastest section within a run",()=>{
    const samples=[];

    let distance=0;

    for(let second=0;second<=360;second+=10){
        if(second>0){
            const speed=second>90&&second<=270
                ?4
                :2;

            distance+=speed*10;
        }

        samples.push({
            elapsed_milliseconds:second*1000,

            distance_m:distance,

            heart_rate_bpm:160,
        });
    }

    const [effort]=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.equal(effort.distanceM,720);

    assert.equal(effort.averageSpeedMps,4);

    assert.equal(effort.paceSecondsPerKm,250);

    assert.equal(effort.startElapsedMs,90000);
});


test("Calculates average heart rate",()=>{
    const samples=createSamples(
        300,
        3,
        155
    );

    const [effort]=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.equal(effort.averageHeartRate,155);

    assert.equal(effort.heartRateCoverage,1);
});


test("Handles missing heart rate measurements",()=>{
    const samples=createSamples(
        300,
        3,
        null
    );

    const [effort]=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.equal(effort.averageHeartRate,null);

    assert.equal(effort.heartRateCoverage,0);

    assert.equal(effort.distanceM,540);
});


test("Does not bridge long recording gaps",()=>{
    const samples=[
        ...createSamples(120,3),

        ...createSamples(120,3).map(
            sample=>({
                ...sample,

                elapsed_milliseconds:
                    sample.elapsed_milliseconds+200000,

                distance_m:
                    sample.distance_m+360,
            })
        ),
    ];

    const efforts=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.equal(efforts.length,0);
});


test("Interpolates irregular recording intervals",()=>{
    const times=[
        0,7,18,29,43,59,71,87,
        104,119,137,154,169,185,200,
    ];

    const samples=times.map(
        second=>({
            elapsed_milliseconds:second*1000,

            distance_m:second*3,

            heart_rate_bpm:150,
        })
    );

    const [effort]=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.ok(
        Math.abs(effort.distanceM-540)<0.001
    );

    assert.equal(
        effort.averageHeartRate,
        150
    );
});


test("Does not bridge distance resets",()=>{
    const samples=[
        ...createSamples(120,3),

        ...createSamples(120,3).map(
            sample=>({
                ...sample,

                elapsed_milliseconds:
                    sample.elapsed_milliseconds+130000,
            })
        ),
    ];

    const efforts=extractSustainedEfforts(
        samples,
        [180]
    );

    assert.equal(efforts.length,0);
});


test("Does not invent efforts from short activities",()=>{
    const samples=createSamples(
        60,
        3
    );

    const efforts=extractSustainedEfforts(samples);

    assert.equal(efforts.length,0);
});


test("Handles empty activity samples",()=>{
    const efforts=extractSustainedEfforts([]);

    assert.deepEqual(efforts,[]);
});


test("Rejects invalid effort durations",()=>{
    const samples=createSamples(
        600,
        3
    );

    const efforts=extractSustainedEfforts(
        samples,
        [0,-1,NaN,180,180]
    );

    assert.equal(efforts.length,1);

    assert.equal(efforts[0].durationSeconds,180);
});