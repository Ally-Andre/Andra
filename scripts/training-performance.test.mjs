import test from "node:test";
import assert from "node:assert/strict";

import{
    buildPerformanceHistory,
} from "../frontend/src/lib/training/performance.ts";


const now=new Date(
    "2026-12-27T12:00:00+02:00"
);


function run(id,date,distance,elapsed,timer=elapsed){
    return {
        id,
        name:`Running activity ${id}`,
        started_at:`${date}T06:00:00+02:00`,
        distance_m:distance,
        elapsed_time_seconds:elapsed,
        timer_time_seconds:timer,
    };
}


const activities=[
    run("1","2026-12-27",8000,3000),
    run("2","2026-12-20",5030,1800),
    run("3","2026-12-15",5000,1650),
    run("4","2026-11-15",10020,3300),
    run("5","2026-09-15",21110,7500),
    run("6","2026-08-01",5000,1920),
    run("7","2026-05-01",5000,1800),
];


test("Separates recent and historical performance",()=>{
    const result=buildPerformanceHistory(
        activities,
        now
    );

    assert.equal(result.recent.totalRuns,4);

    assert.equal(result.historical.totalRuns,6);
});


test("Calculates the longest historical run",()=>{
    const result=buildPerformanceHistory(
        activities,
        now
    );

    assert.equal(
        result.historical.longestRunM,
        21110
    );

    assert.equal(
        result.recent.longestRunM,
        10020
    );
});


test("Identifies standard race distance candidates",()=>{
    const result=buildPerformanceHistory(
        activities,
        now
    );

    const distances=result.historical.benchmarks.map(
        benchmark=>benchmark.distanceCategory
    );

    assert.ok(distances.includes("5 km"));

    assert.ok(distances.includes("10 km"));

    assert.ok(distances.includes("Half marathon"));

    assert.ok(!distances.includes("Marathon"));
});


test("Ranks candidates by elapsed pace",()=>{
    const result=buildPerformanceHistory(
        activities,
        now
    );

    const candidates=result.recent.benchmarks.filter(
        benchmark=>benchmark.distanceCategory==="5 km"
    );

    assert.equal(candidates[0].activityId,"3");

    assert.equal(
        candidates[0].paceSecondsPerKm,
        330
    );
});


test("Preserves actual measured distance",()=>{
    const result=buildPerformanceHistory(
        activities,
        now
    );

    const benchmark=result.historical.benchmarks.find(
        benchmark=>
            benchmark.distanceCategory==="Half marathon"
    );

    assert.equal(benchmark.distanceM,21110);

    assert.equal(benchmark.elapsedSeconds,7500);
});


test("Uses elapsed rather than moving time",()=>{
    const result=buildPerformanceHistory(
        [
            run("1","2026-12-25",5000,1800,1500),
        ],
        now
    );

    assert.equal(
        result.recent.benchmarks[0].paceSecondsPerKm,
        360
    );
});


test("Does not classify an 8 km run as a race benchmark",()=>{
    const result=buildPerformanceHistory(
        [
            run("1","2026-12-27",8000,3000),
        ],
        now
    );

    assert.equal(result.recent.totalRuns,1);

    assert.equal(result.recent.benchmarks.length,0);
});


test("Handles missing elapsed time",()=>{
    const result=buildPerformanceHistory(
        [
            run("1","2026-12-25",5000,null,1500),
        ],
        now
    );

    assert.equal(result.recent.totalRuns,1);

    assert.equal(result.recent.benchmarks.length,0);
});


test("Does not count duplicate activities",()=>{
    const result=buildPerformanceHistory(
        [...activities,activities[0]],
        now
    );

    assert.equal(result.recent.totalRuns,4);

    assert.equal(result.historical.totalRuns,6);
});


test("Handles empty activity history",()=>{
    const result=buildPerformanceHistory([],now);

    assert.equal(result.recent.totalRuns,0);

    assert.equal(result.recent.longestRunM,0);

    assert.equal(result.recent.benchmarks.length,0);
});


test("Ignores future activities",()=>{
    const result=buildPerformanceHistory(
        [
            run("1","2026-12-28",5000,1800),
        ],
        now
    );

    assert.equal(result.recent.totalRuns,0);
});


test("Rejects distances outside benchmark tolerance",()=>{
    const result=buildPerformanceHistory(
        [
            run("1","2026-12-25",4700,1650),
        ],
        now
    );

    assert.equal(result.recent.totalRuns,1);

    assert.equal(result.recent.benchmarks.length,0);
});