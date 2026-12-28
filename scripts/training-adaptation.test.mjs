import test from "node:test";

import assert from "node:assert/strict";

import{
    calculateTrainingAdaptation,
    constrainAdaptiveProfile,
} from "../frontend/src/lib/training/adaptation.ts";

import{
    generateTrainingDraft,
} from "../frontend/src/lib/training/generator.ts";


// Synthetic athlete preferences.

const profile={

    running_days:[2,4,7],

    long_run_day:7,

    weekly_distance_m:null,

};


// Create repeatable synthetic training evidence.

function evidence({

    distance=10400,

    runs=2,

    days=2,

    confirmed=2,

    skipped=0,

    unmatched=0,

    average=11000,

    quality="established",

}={}){

    const latest={

        startDate:"2026-12-21",

        endDate:"2026-12-27",

        distanceM:distance,

        runCount:runs,

        runningDayCount:days,

        longestRunM:Math.ceil(
            distance/Math.max(runs,1)
        ),

    };


    const baseline={

        asOf:"2026-12-28T06:00:00Z",

        weeks:[

            {
                ...latest,

                startDate:"2026-12-14",

                endDate:"2026-12-20",
            },

            latest,

        ],

        currentWeek:{

            runCount:0,

        },

        averageWeeklyDistanceM:average,

        activeWeeks:2,

        totalRuns:runs+2,

        daysSinceLastRun:1,

        historyQuality:quality,

    };


    const week={

        status:"closed",

        startDate:latest.startDate,

        endDate:latest.endDate,

        workouts:{

            planned:2,

            confirmed,

            skipped,

            cancelled:0,

            completedWithoutMatch:0,

            upcoming:0,

            awaitingRun:0,

            noRecordedRun:0,

            needsReview:0,

        },

        plannedDistanceM:10000,

        recordedDistanceM:distance,

        recordedRuns:runs,

        runningDays:days,

        unconfirmedRuns:unmatched,

        missingDistanceRuns:0,

        missingPlannedDistances:0,

        missingConfirmedActivities:0,

    };


    const intensity={

        availableRuns:runs,

        lowZoneDominantRuns:runs,

        highZoneDominantRuns:0,

    };


    return{

        baseline,

        week,

        intensity,

    };

}


function decide(input){

    return calculateTrainingAdaptation(

        input.baseline,

        input.week,

        input.intensity

    );

}


// TEST 1

test("Allows progression only within observed volume",()=>{

    const result=decide(
        evidence()
    );

    assert.equal(
        result.status,
        "available"
    );

    assert.equal(
        result.direction,
        "progress"
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10400
    );

});


// TEST 2

test("Caps progression at five percent of previous planned volume",()=>{

    const result=decide(
        evidence({

            distance:11000,

            average:12000,

        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10500
    );

});


// TEST 3

test("Maintains volume when recorded volume equals plan",()=>{

    const result=decide(
        evidence({
            distance:10000,
        })
    );

    assert.equal(
        result.direction,
        "maintain"
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10000
    );

});


// TEST 4

test("High-zone dominant evidence reduces ceiling",()=>{

    const input=evidence();

    input.intensity.lowZoneDominantRuns=1;

    input.intensity.highZoneDominantRuns=1;

    const result=decide(input);

    assert.equal(
        result.maximumWeeklyDistanceM,
        9000
    );

});


// TEST 5

test("Missing intensity prevents progression",()=>{

    const input=evidence();

    input.intensity.availableRuns=0;

    input.intensity.lowZoneDominantRuns=0;

    const result=decide(input);

    assert.equal(
        result.maximumWeeklyDistanceM,
        10000
    );

});


// TEST 6

test("Missed workouts reduce volume and frequency",()=>{

    const result=decide(
        evidence({

            distance:8000,

            runs:1,

            days:1,

            confirmed:1,

            skipped:1,

        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        7200
    );

    assert.equal(
        result.maximumRunningDays,
        1
    );

});


// TEST 7

test("No completed workout evidence requires review",()=>{

    const result=decide(
        evidence({

            distance:0,

            runs:0,

            days:0,

            confirmed:0,

            skipped:2,

        })
    );

    assert.equal(
        result.status,
        "review_required"
    );

});


// TEST 8

test("Unmatched runs do not justify progression",()=>{

    const result=decide(
        evidence({

            runs:3,

            days:3,

            unmatched:1,

        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10000
    );

    assert.equal(
        result.maximumRunningDays,
        2
    );

});


// TEST 9

test("Unresolved workouts require review",()=>{

    const input=evidence();

    input.week.workouts.confirmed=1;

    input.week.workouts.needsReview=1;

    assert.equal(
        decide(input).status,
        "review_required"
    );

});


// TEST 10

test("Missing distance evidence requires review",()=>{

    const input=evidence();

    input.week.missingDistanceRuns=1;

    assert.equal(
        decide(input).status,
        "review_required"
    );

});


// TEST 11

test("Disagreement with baseline requires review",()=>{

    const input=evidence();

    input.week.recordedDistanceM=12000;

    assert.equal(
        decide(input).status,
        "review_required"
    );

});


// TEST 12

test("Stale training review requires review",()=>{

    const input=evidence();

    input.week.endDate="2026-12-20";

    assert.equal(
        decide(input).status,
        "review_required"
    );

});


// TEST 13

test("Limited training history prevents progression",()=>{

    const result=decide(
        evidence({
            quality:"limited",
        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10000
    );

});


// TEST 14

test("Historical average is an upper limit",()=>{

    const result=decide(
        evidence({
            average:8500,
        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        8500
    );

});


// TEST 15

test("Invalid intensity counts require review",()=>{

    const input=evidence();

    input.intensity.highZoneDominantRuns=2;

    assert.equal(
        decide(input).status,
        "review_required"
    );

});


// TEST 16

test("Preserves original profile and preferred long-run day",()=>{

    const original=structuredClone(
        profile
    );


    const constrained=constrainAdaptiveProfile(

        profile,

        {
            runningDays:[2,4,7],
        },

        {
            maximumRunningDays:2,

            maximumWeeklyDistanceM:8000,
        }

    );


    assert.deepEqual(
        constrained.running_days,
        [2,7]
    );

    assert.equal(
        constrained.long_run_day,
        7
    );

    assert.deepEqual(
        profile,
        original
    );

});


// TEST 17

test("Existing generator respects adaptation limits",()=>{

    const input=evidence();


    const initial=generateTrainingDraft(

        input.baseline,

        profile

    );


    assert.equal(
        initial.status,
        "available"
    );


    const decision=decide(
        input
    );


    assert.equal(
        decision.status,
        "available"
    );


    const constrained=constrainAdaptiveProfile(

        profile,

        initial.plan,

        decision

    );


    const next=generateTrainingDraft(

        input.baseline,

        constrained

    );


    assert.equal(
        next.status,
        "available"
    );


    assert.equal(
        next.plan.workouts.length,
        7
    );


    assert.ok(

        next.plan.totalDistanceM<=
            decision.maximumWeeklyDistanceM

    );


    assert.ok(

        next.plan.runningDays.length<=
            decision.maximumRunningDays

    );


    assert.equal(

        next.plan.workouts.reduce(

            (sum,workout)=>

                sum+workout.planned_distance_m,

            0

        ),

        next.plan.totalDistanceM

    );

});


// TEST 18

test("Excessive extra recorded volume does not justify progression",()=>{

    const result=decide(
        evidence({

            distance:12500,

            average:13000,

        })
    );

    assert.equal(
        result.maximumWeeklyDistanceM,
        10000
    );

});