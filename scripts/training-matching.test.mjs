import test from "node:test";
import assert from "node:assert/strict";

import{
    matchTrainingWorkouts,
    assessWorkoutDistance,
} from "../frontend/src/lib/training/matching.ts";


const now=new Date(
    "2026-12-30T12:00:00Z"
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


test("Matches a single run to a single workout",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [activity()],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "candidate"
    );

    assert.equal(
        result.workouts[0].activity.id,
        "activity-1"
    );
});


test("Uses South African calendar dates",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity({
                started_at:"2026-12-27T22:30:00Z",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "candidate"
    );
});


test("Identifies a completed distance target",()=>{

    const distance=assessWorkoutDistance(
        5000,
        5200
    );

    assert.equal(
        distance.classification,
        "on_target"
    );

    assert.equal(
        distance.adherencePercent,
        104
    );
});


test("Identifies below-target distance",()=>{

    assert.equal(
        assessWorkoutDistance(
            5000,
            4000
        ).classification,
        "below_target"
    );
});


test("Identifies above-target distance",()=>{

    assert.equal(
        assessWorkoutDistance(
            5000,
            6000
        ).classification,
        "above_target"
    );
});


test("Includes both tolerance boundaries",()=>{

    assert.equal(
        assessWorkoutDistance(
            5000,
            4500
        ).classification,
        "on_target"
    );

    assert.equal(
        assessWorkoutDistance(
            5000,
            5500
        ).classification,
        "on_target"
    );
});


test("Handles missing distance measurements",()=>{

    assert.equal(
        assessWorkoutDistance(null,5000),
        null
    );

    assert.equal(
        assessWorkoutDistance(5000,null),
        null
    );

    assert.equal(
        assessWorkoutDistance(0,5000),
        null
    );
});


test("Requires review for multiple runs",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity(),

            activity({
                id:"activity-2",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "review"
    );

    assert.equal(
        result.workouts[0].activity,
        null
    );

    assert.equal(
        result.workouts[0].candidates.length,
        2
    );
});


test("Does not assign one run to multiple workouts",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout(),

            workout({
                id:"workout-2",
            }),
        ]),
        [activity()],
        now
    );

    assert.ok(
        result.workouts.every(
            item=>item.status==="review"
        )
    );
});


test("Identifies unplanned rest-day running",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout({
                workout_type:"rest",
                planned_distance_m:0,
            }),
        ]),
        [activity()],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "rest"
    );

    assert.equal(
        result.unplannedActivities.length,
        1
    );

    assert.equal(
        result.unplannedActivities[0].reason,
        "rest_day"
    );
});


test("Identifies runs on unscheduled days",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity({
                started_at:"2026-12-29T05:00:00Z",
            }),
        ],
        now
    );

    assert.equal(
        result.unplannedActivities[0].reason,
        "no_workout"
    );
});


test("Does not mark unmatched workouts as skipped",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "no_recorded_run"
    );

    assert.equal(
        result.workouts[0].workout.status,
        "scheduled"
    );
});


test("Identifies workouts awaiting today's run",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout({
                scheduled_date:"2026-12-30",
            }),
        ]),
        [],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "awaiting_run"
    );
});


test("Identifies upcoming workouts",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout({
                scheduled_date:"2027-01-01",
            }),
        ]),
        [],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "upcoming"
    );
});


test("Preserves previously completed workouts",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout({
                status:"completed",
            }),
        ]),
        [activity()],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "closed"
    );

    assert.equal(
        result.workouts[0].workout.status,
        "completed"
    );
});


test("Does not match cycling activities",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity({
                sport:"cycling",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].activity,
        null
    );
});


test("Ignores activities outside the plan",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity({
                started_at:"2026-12-25T05:00:00Z",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].activity,
        null
    );

    assert.equal(
        result.unplannedActivities.length,
        0
    );
});


test("Ignores future activities",()=>{

    const result=matchTrainingWorkouts(
        plan([
            workout({
                scheduled_date:"2026-12-30",
            }),
        ]),
        [
            activity({
                started_at:"2026-12-30T20:00:00Z",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "awaiting_run"
    );
});


test("Ignores invalid activity timestamps",()=>{

    const result=matchTrainingWorkouts(
        plan(),
        [
            activity({
                started_at:"invalid",
            }),
        ],
        now
    );

    assert.equal(
        result.workouts[0].activity,
        null
    );
});


test("Does not count duplicate activities twice",()=>{

    const run=activity();

    const result=matchTrainingWorkouts(
        plan(),
        [run,run],
        now
    );

    assert.equal(
        result.workouts[0].status,
        "candidate"
    );

    assert.equal(
        result.workouts[0].candidates.length,
        1
    );
});


test("Rejects conflicting duplicate activities",()=>{

    assert.throws(()=>{

        matchTrainingWorkouts(
            plan(),
            [
                activity(),

                activity({
                    distance_m:6000,
                }),
            ],
            now
        );

    },/Conflicting duplicate activity/);
});


test("Rejects inactive plans",()=>{

    for(const status of[
        "draft",
        "archived",
        "completed",
    ]){

        assert.throws(()=>{

            matchTrainingWorkouts(
                {
                    ...plan(),
                    status,
                },
                [activity()],
                now
            );

        },/Only active training plans/);
    }
});


test("Rejects duplicate workout IDs",()=>{

    assert.throws(()=>{

        matchTrainingWorkouts(
            plan([
                workout(),
                workout(),
            ]),
            [],
            now
        );

    },/Duplicate planned workout ID/);
});


test("Rejects workouts outside the plan dates",()=>{

    assert.throws(()=>{

        matchTrainingWorkouts(
            plan([
                workout({
                    scheduled_date:"2027-01-04",
                }),
            ]),
            [],
            now
        );

    },/Workout date is outside/);
});


test("Does not mutate the inputs",()=>{

    const trainingPlan=plan();

    const activities=[activity()];

    const originalPlan=structuredClone(
        trainingPlan
    );

    const originalActivities=structuredClone(
        activities
    );

    matchTrainingWorkouts(
        trainingPlan,
        activities,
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