import test from "node:test";
import assert from "node:assert/strict";

import{
    buildTrainingBaseline,
    getHistoryWindow,
} from "../frontend/src/lib/training/baseline.ts";


const now=new Date(
    "2026-12-27T12:00:00+02:00"
);


function run(id,date,distance,duration){
    return {
        id,
        started_at:`${date}T06:00:00+02:00`,
        distance_m:distance,
        timer_time_seconds:duration,
    };
}


const activities=[
    run("1","2026-11-24",6000,2160),
    run("2","2026-11-26",6000,2160),
    run("3","2026-11-29",6000,2160),

    run("4","2026-12-01",6000,2160),
    run("5","2026-12-03",6000,2160),
    run("6","2026-12-06",10000,3600),

    run("7","2026-12-08",5000,1800),
    run("8","2026-12-10",5000,1800),
    run("9","2026-12-13",10000,3600),

    run("10","2026-12-15",6000,2160),
    run("11","2026-12-17",6000,2160),
    run("12","2026-12-20",12000,4320),

    run("13","2026-12-24",5000,1800),
];


test("Calculates the correct history window",()=>{
    const window=getHistoryWindow(now);

    assert.equal(
        window.start,
        "2026-11-22T22:00:00.000Z"
    );
});


test("Calculates weekly running distances",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.deepEqual(
        result.weeks.map(
            week=>week.distanceM
        ),
        [18000,22000,20000,24000]
    );
});


test("Calculates historical training averages",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(
        result.averageWeeklyDistanceM,
        21000
    );

    assert.equal(
        result.averageWeeklyRuns,
        3
    );

    assert.equal(
        result.averageWeeklyRunningDays,
        3
    );

    assert.equal(result.totalRuns,12);

    assert.equal(result.totalDistanceM,84000);
});


test("Calculates longest run and highest mileage",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(result.longestRunM,12000);

    assert.equal(
        result.highestWeeklyDistanceM,
        24000
    );
});


test("Calculates distance-weighted historical pace",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(
        result.averagePaceSecondsPerKm,
        360
    );
});


test("Excludes the current incomplete week",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(
        result.currentWeek.distanceM,
        5000
    );

    assert.equal(
        result.averageWeeklyDistanceM,
        21000
    );
});


test("Calculates consistency and data coverage",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(result.activeWeeks,4);

    assert.equal(result.consistencyPercent,100);

    assert.equal(
        result.historyQuality,
        "established"
    );
});


test("Identifies the most recent run",()=>{
    const result=buildTrainingBaseline(
        activities,
        now
    );

    assert.equal(
        result.lastRunDate,
        "2026-12-24"
    );

    assert.equal(result.daysSinceLastRun,3);
});


test("Does not count duplicate activities",()=>{
    const result=buildTrainingBaseline(
        [...activities,activities[0]],
        now
    );

    assert.equal(result.totalRuns,12);

    assert.equal(result.totalDistanceM,84000);
});


test("Handles missing historical data",()=>{
    const result=buildTrainingBaseline(
        [],
        now
    );

    assert.equal(result.totalRuns,0);

    assert.equal(
        result.averageWeeklyDistanceM,
        0
    );

    assert.equal(
        result.averagePaceSecondsPerKm,
        null
    );

    assert.equal(
        result.historyQuality,
        "none"
    );
});


test("Handles missing activity duration",()=>{
    const result=buildTrainingBaseline(
        [
            run("1","2026-12-15",5000,null),
            run("2","2026-12-16",6000,2160),
        ],
        now
    );

    assert.equal(
        result.averagePaceSecondsPerKm,
        360
    );

    assert.equal(result.totalDistanceM,11000);
});


test("Rejects invalid and future activities",()=>{
    const result=buildTrainingBaseline(
        [
            run("1","2026-12-15",-1000,300),
            run("2","2026-12-28",5000,1800),
        ],
        now
    );

    assert.equal(result.totalRuns,0);

    assert.equal(result.currentWeek.runCount,0);
});