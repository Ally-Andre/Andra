import test from "node:test";
import assert from "node:assert/strict";

import{
    reviewTrainingWeek,
} from "../frontend/src/lib/training/weekly-review.ts";


const now=new Date(
    "2027-01-04T12:00:00Z"
);


function workout(overrides={}){

    return{
        id:"workout-1",
        scheduled_date:"2026-12-28",
        workout_type:"easy",
        title:"Easy run",
        planned_distance_m:5000,
        status:"scheduled",
        ...overrides,
    };
}


function activity(overrides={}){

    return{
        id:"activity-1",
        name:"Morning run",
        sport:"running",
        started_at:"2026-12-28T05:00:00Z",
        distance_m:5000,
        ...overrides,
    };
}


function plan(workouts=[workout()]){

    return{
        id:"plan-1",
        start_date:"2026-12-28",
        end_date:"2027-01-03",
        status:"active",
        workouts,
    };
}


function match(overrides={}){

    return{
        id:"match-1",
        planned_workout_id:"workout-1",
        activity_id:"activity-1",
        ...overrides,
    };
}


test("Identifies a closed training week",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        now
    );

    assert.equal(
        result.status,
        "closed"
    );
});


test("Identifies a training week in progress",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        new Date("2026-12-30T12:00:00Z")
    );

    assert.equal(
        result.status,
        "in_progress"
    );
});


test("Identifies an upcoming training week",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        new Date("2026-12-27T12:00:00Z")
    );

    assert.equal(
        result.status,
        "upcoming"
    );
});


test("Calculates planned weekly distance",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout(),

            workout({
                id:"workout-2",
                scheduled_date:"2026-12-31",
                planned_distance_m:7000,
            }),
        ]),
        [],
        [],
        now
    );

    assert.equal(
        result.plannedDistanceM,
        12000
    );
});


test("Calculates total recorded distance",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity(),

            activity({
                id:"activity-2",
                distance_m:3000,
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.recordedDistanceM,
        8000
    );
});


test("Calculates confirmed workout distance",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"completed",
            }),
        ]),
        [
            activity({
                distance_m:5200,
            }),
        ],
        [match()],
        now
    );

    assert.equal(
        result.confirmedDistanceM,
        5200
    );

    assert.equal(
        result.workouts.confirmed,
        1
    );
});


test("Calculates distance adherence",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                distance_m:5200,
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.distanceAdherencePercent,
        104
    );
});


test("Calculates completion adherence independently",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"completed",
            }),

            workout({
                id:"workout-2",
                scheduled_date:"2026-12-31",
            }),
        ]),
        [activity()],
        [match()],
        now
    );

    assert.equal(
        result.completionPercent,
        50
    );
});


test("Does not count provisional matches as completed",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [activity()],
        [],
        now
    );

    assert.equal(
        result.workouts.confirmed,
        0
    );

    assert.equal(
        result.workouts.needsReview,
        1
    );

    assert.equal(
        result.requiresReview,
        true
    );
});


test("Counts completed workouts without associations",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"completed",
            }),
        ]),
        [],
        [],
        now
    );

    assert.equal(
        result.workouts.completedWithoutMatch,
        1
    );

    assert.equal(
        result.requiresReview,
        true
    );
});


test("Counts explicitly skipped workouts",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"skipped",
            }),
        ]),
        [],
        [],
        now
    );

    assert.equal(
        result.workouts.skipped,
        1
    );
});


test("Excludes cancelled workouts from adherence",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"cancelled",
            }),
        ]),
        [],
        [],
        now
    );

    assert.equal(
        result.workouts.cancelled,
        1
    );

    assert.equal(
        result.workouts.planned,
        0
    );

    assert.equal(
        result.completionPercent,
        null
    );
});


test("Does not infer skipped workouts from missing runs",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        now
    );

    assert.equal(
        result.workouts.noRecordedRun,
        1
    );

    assert.equal(
        result.workouts.skipped,
        0
    );
});


test("Counts today's workout as awaiting a run",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        new Date("2026-12-28T05:00:00Z")
    );

    assert.equal(
        result.workouts.awaitingRun,
        1
    );
});


test("Counts upcoming workouts",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [],
        [],
        new Date("2026-12-27T12:00:00Z")
    );

    assert.equal(
        result.workouts.upcoming,
        1
    );
});


test("Includes unconfirmed runs in total running volume",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [activity()],
        [],
        now
    );

    assert.equal(
        result.unconfirmedRuns,
        1
    );

    assert.equal(
        result.unconfirmedDistanceM,
        5000
    );

    assert.equal(
        result.recordedDistanceM,
        5000
    );
});


test("Identifies running on planned rest days",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                workout_type:"rest",
                planned_distance_m:0,
            }),
        ]),
        [activity()],
        [],
        now
    );

    assert.equal(
        result.restDayRuns,
        1
    );

    assert.equal(
        result.workouts.planned,
        0
    );
});


test("Counts unique running days",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity(),

            activity({
                id:"activity-2",
            }),

            activity({
                id:"activity-3",
                started_at:"2026-12-30T05:00:00Z",
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.recordedRuns,
        3
    );

    assert.equal(
        result.runningDays,
        2
    );
});


test("Identifies the longest recorded run",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity(),

            activity({
                id:"activity-2",
                distance_m:8000,
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.longestRunM,
        8000
    );
});


test("Does not count duplicate activities twice",()=>{

    const run=activity();

    const result=reviewTrainingWeek(
        plan(),
        [run,run],
        [],
        now
    );

    assert.equal(
        result.recordedRuns,
        1
    );

    assert.equal(
        result.recordedDistanceM,
        5000
    );
});


test("Rejects conflicting duplicate activities",()=>{

    assert.throws(()=>{

        reviewTrainingWeek(
            plan(),
            [
                activity(),

                activity({
                    distance_m:7000,
                }),
            ],
            [],
            now
        );

    },/Conflicting duplicate activity/);
});


test("Excludes activities outside the week",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                started_at:"2026-12-25T05:00:00Z",
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.recordedRuns,
        0
    );
});


test("Uses South African calendar boundaries",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                started_at:"2026-12-27T22:30:00Z",
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.recordedRuns,
        1
    );
});


test("Excludes non-running activities",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                sport:"cycling",
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.recordedRuns,
        0
    );
});


test("Excludes future activities",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                started_at:"2026-12-30T05:00:00Z",
            }),
        ],
        [],
        new Date("2026-12-29T12:00:00Z")
    );

    assert.equal(
        result.recordedRuns,
        0
    );
});


test("Does not calculate distance adherence from missing measurements",()=>{

    const result=reviewTrainingWeek(
        plan(),
        [
            activity({
                distance_m:null,
            }),
        ],
        [],
        now
    );

    assert.equal(
        result.missingDistanceRuns,
        1
    );

    assert.equal(
        result.distanceAdherencePercent,
        null
    );
});


test("Identifies missing planned distance targets",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                planned_distance_m:null,
            }),
        ]),
        [activity()],
        [],
        now
    );

    assert.equal(
        result.missingPlannedDistances,
        1
    );

    assert.equal(
        result.distanceAdherencePercent,
        null
    );
});


test("Identifies missing confirmed activity measurements",()=>{

    const result=reviewTrainingWeek(
        plan([
            workout({
                status:"completed",
            }),
        ]),
        [],
        [match()],
        now
    );

    assert.equal(
        result.missingConfirmedActivities,
        1
    );

    assert.equal(
        result.requiresReview,
        true
    );
});


test("Rejects draft training plans",()=>{

    assert.throws(()=>{

        reviewTrainingWeek(
            {
                ...plan(),
                status:"draft",
            },
            [],
            [],
            now
        );

    },/Only approved training plans/);
});


test("Rejects training periods longer than seven days",()=>{

    assert.throws(()=>{

        reviewTrainingWeek(
            {
                ...plan(),
                end_date:"2027-01-10",
            },
            [],
            [],
            now
        );

    },/Expected a seven-day/);
});


test("Rejects inconsistent confirmed workout status",()=>{

    assert.throws(()=>{

        reviewTrainingWeek(
            plan(),
            [activity()],
            [match()],
            now
        );

    },/Confirmed workout status is inconsistent/);
});


test("Rejects duplicate activity associations",()=>{

    assert.throws(()=>{

        reviewTrainingWeek(
            plan(),
            [activity()],
            [
                match(),

                match({
                    id:"match-2",
                    planned_workout_id:"workout-2",
                }),
            ],
            now
        );

    },/Conflicting confirmed workout associations/);
});


test("Does not mutate the input data",()=>{

    const trainingPlan=plan();

    const activities=[activity()];

    const originalPlan=structuredClone(
        trainingPlan
    );

    const originalActivities=structuredClone(
        activities
    );

    reviewTrainingWeek(
        trainingPlan,
        activities,
        [],
        now
    );

    assert.deepEqual(
        trainingPlan,
        originalPlan
    );

    assert.deepEqual(
        activities,
        originalActivities
    );
});