import test from "node:test";
import assert from "node:assert/strict";

import{
    calculateVdot,
    predictRaceTime,
    calculateRacePace,
    estimateFitness,
} from "../frontend/src/lib/training/fitness.ts";


test("Calculates VDOT from a 25 minute 5 km",()=>{
    const vdot=calculateVdot(5000,1500);

    assert.ok(vdot!==null);

    assert.ok(
        Math.abs(vdot-38.3)<0.1
    );
});


test("Recovers the original benchmark time",()=>{
    const vdot=calculateVdot(5000,1500);

    assert.ok(vdot!==null);

    const prediction=predictRaceTime(
        5000,
        vdot
    );

    assert.equal(prediction,1500);
});


test("Predicts a valid longer-distance equivalent",()=>{
    const vdot=calculateVdot(5000,1500);

    assert.ok(vdot!==null);

    const prediction=predictRaceTime(
        10000,
        vdot
    );

    assert.ok(prediction!==null);

    assert.ok(prediction>3000);
});


test("Higher VDOT produces a faster equivalent",()=>{
    const slower=predictRaceTime(10000,35);

    const faster=predictRaceTime(10000,45);

    assert.ok(slower!==null);

    assert.ok(faster!==null);

    assert.ok(faster<slower);
});


test("Supports half marathon and marathon distances",()=>{
    const half=predictRaceTime(21097.5,40);

    const marathon=predictRaceTime(42195,40);

    assert.ok(half!==null);

    assert.ok(marathon!==null);

    assert.ok(marathon>half);
});


test("Calculates race pace correctly",()=>{
    assert.equal(
        calculateRacePace(5000,1500),
        300
    );
});


test("Rejects invalid performance measurements",()=>{
    assert.equal(calculateVdot(0,1500),null);

    assert.equal(calculateVdot(5000,0),null);

    assert.equal(calculateVdot(-5000,1500),null);

    assert.equal(calculateVdot(5000,NaN),null);
});


test("Rejects unsupported VDOT values",()=>{
    assert.equal(
        predictRaceTime(5000,1000),
        null
    );

    assert.equal(
        predictRaceTime(5000,-10),
        null
    );
});


test("Preserves selected benchmark metadata",()=>{
    const fitness=estimateFitness({
        activityId:"example-run",
        activityName:"Example 5 km",
        distanceCategory:"5 km",
        startedAt:"2026-12-20T06:00:00Z",
        distanceM:5000,
        elapsedSeconds:1500,
        paceSecondsPerKm:300,
    });

    assert.ok(fitness!==null);

    assert.equal(
        fitness.benchmarkId,
        "example-run"
    );

    assert.equal(
        fitness.benchmarkTimeSeconds,
        1500
    );
});