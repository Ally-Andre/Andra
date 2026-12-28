import test from "node:test";
import assert from "node:assert/strict";
import{
    buildWorkoutGuidance,
} from "../frontend/src/lib/training/workout-guidance.ts";

const now=new Date(
    "2026-12-28T01:00:00Z"
);

function run(
    id,
    day,
    time=1800,
    classification="low_zone_dominant"
){
    return {
        activityId:id,
        startedAt:
            `2026-12-${day}T05:00:00Z`,
        distanceM:3000,
        timerSeconds:time,
        zoneStatus:"available",
        zoneClassification:classification,
        zoneCoverage:1,
    };
}

function input(runs){
    return {
        runs,
        activeWeeks:4,
        historyQuality:"established",
        observedEstimateAvailable:true,
        calibrationAvailable:true,
    };
}

const runs=[
    run("a",27,1800),
    run("b",25,1980),
    run("c",23,2100),
];

test("Returns observed pace range and median for qualifying runs",()=>{
    const result=buildWorkoutGuidance(
        input(runs),
        now
    );
    assert.deepEqual(
        result.paceReference,
        {
            runs:3,
            fastest:600,
            slowest:700,
            median:660,
        }
    );
    assert.equal(
        result.fasterWorkoutReview,
        "review_available"
    );
});

test("Does not use high-zone runs for pace reference",()=>{
    const high=runs.map(
        run=>({
            ...run,
            zoneClassification:"high_zone_dominant",
        })
    );
    const result=buildWorkoutGuidance(
        input(high),
        now
    );
    assert.equal(
        result.paceReference,
        null
    );
    assert.equal(
        result.fasterWorkoutReview,
        "not_ready"
    );
});

test("Does not turn uncalibrated estimates into speed-work clearance",()=>{
    const result=buildWorkoutGuidance(
        {
            ...input(runs),
            calibrationAvailable:false,
        },
        now
    );
    assert.ok(result.paceReference);
    assert.equal(
        result.fasterWorkoutReview,
        "not_ready"
    );
});

test("Requires independent qualifying runs",()=>{
    const result=buildWorkoutGuidance(
        input([
            runs[0],
            runs[0],
            runs[0],
        ]),
        now
    );
    assert.equal(
        result.recentRuns,
        1
    );
    assert.equal(
        result.paceReference,
        null
    );
});

test("Rejects insufficient zone coverage",()=>{
    const result=buildWorkoutGuidance(
        input(
            runs.map(run=>({
                ...run,
                zoneCoverage:0.5,
            }))
        ),
        now
    );
    assert.equal(
        result.paceReference,
        null
    );
});

test("Excludes old and future activities",()=>{
    const result=buildWorkoutGuidance(
        input([
            ...runs,
            {
                ...runs[0],
                activityId:"old",
                startedAt:"2026-11-01T05:00:00Z",
            },
            {
                ...runs[0],
                activityId:"future",
                startedAt:"2027-01-01T05:00:00Z",
            },
        ]),
        now
    );
    assert.equal(
        result.recentRuns,
        3
    );
});

test("Recent higher intensity blocks faster workout review",()=>{
    const result=buildWorkoutGuidance(
        input([
            ...runs,
            run(
                "d",
                27,
                1900,
                "high_zone_dominant"
            ),
        ]),
        now
    );
    assert.equal(
        result.fasterWorkoutReview,
        "not_ready"
    );
});