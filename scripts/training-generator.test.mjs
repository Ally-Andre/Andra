import test from "node:test";
import assert from "node:assert/strict";

import{
    buildTrainingBaseline,
} from "../frontend/src/lib/training/baseline.ts";

import{
    generateTrainingDraft,
} from "../frontend/src/lib/training/generator.ts";


// Fixed calculation date

const now=new Date(
    "2026-12-28T00:30:00+02:00"
);


// Synthetic historical runs

const activities=[
    {
        id:"run-1",
        started_at:"2026-12-15T05:00:00Z",
        distance_m:4000,
        timer_time_seconds:1600,
    },
    {
        id:"run-2",
        started_at:"2026-12-18T05:00:00Z",
        distance_m:4000,
        timer_time_seconds:1600,
    },
    {
        id:"run-3",
        started_at:"2026-12-22T05:00:00Z",
        distance_m:4000,
        timer_time_seconds:1600,
    },
    {
        id:"run-4",
        started_at:"2026-12-27T05:00:00Z",
        distance_m:4000,
        timer_time_seconds:1600,
    },
];


// Example athlete profile

const profile={
    running_days:[1,2,4,7],
    long_run_day:7,
    weekly_distance_m:20000,
};


function baseline(){
    return buildTrainingBaseline(
        activities,
        now
    );
}


function getPlan(result){
    assert.equal(
        result.status,
        "available"
    );

    return result.plan;
}


// Generate a valid initial draft

test("Generates a seven-day draft training plan",()=>{

    const result=generateTrainingDraft(
        baseline(),
        profile
    );

    const plan=getPlan(result);

    assert.equal(plan.status,"draft");

    assert.equal(plan.workouts.length,7);

    assert.equal(plan.start_date,"2026-12-28");

    assert.equal(plan.end_date,"2027-01-03");
});


// Calendar handling

test("Uses the correct South African calendar date",()=>{

    const result=generateTrainingDraft(
        baseline(),
        profile
    );

    const plan=getPlan(result);

    assert.equal(
        plan.workouts[0].scheduled_date,
        "2026-12-28"
    );

    assert.equal(
        plan.workouts[6].scheduled_date,
        "2027-01-03"
    );
});


test("Starts next Monday when the current week already contains running",()=>{

    const history=[
        ...activities,
        {
            id:"current-run",
            started_at:"2026-12-28T05:00:00Z",
            distance_m:3000,
            timer_time_seconds:1200,
        },
    ];

    const currentBaseline=buildTrainingBaseline(
        history,
        new Date("2026-12-28T12:00:00+02:00")
    );

    const plan=getPlan(
        generateTrainingDraft(
            currentBaseline,
            profile
        )
    );

    assert.equal(
        plan.start_date,
        "2027-01-04"
    );
});


// Weekly volume

test("Does not exceed the historical weekly distance",()=>{

    const history=baseline();

    const plan=getPlan(
        generateTrainingDraft(
            history,
            profile
        )
    );

    assert.ok(
        plan.totalDistanceM<=
        history.averageWeeklyDistanceM
    );

    assert.equal(
        plan.totalDistanceM,
        4000
    );
});


test("Respects a lower preferred weekly distance",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            {
                ...profile,
                weekly_distance_m:3000,
            }
        )
    );

    assert.equal(
        plan.totalDistanceM,
        3000
    );
});


test("Does not exceed the latest completed week's longest run",()=>{

    const history=baseline();

    const latestWeek=history.weeks[
        history.weeks.length-1
    ];

    const plan=getPlan(
        generateTrainingDraft(
            history,
            profile
        )
    );

    for(const workout of plan.workouts){
        assert.ok(
            workout.planned_distance_m<=
            latestWeek.longestRunM
        );
    }
});


// Scheduling

test("Respects preferred running days",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    assert.ok(
        plan.runningDays.every(
            day=>profile.running_days.includes(day)
        )
    );
});


test("Does not automatically increase running frequency",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    assert.equal(
        plan.runningDays.length,
        2
    );
});


test("Retains the preferred long-run day where possible",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    assert.ok(
        plan.runningDays.includes(7)
    );
});


test("Avoids consecutive running days including week boundaries",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    const days=plan.runningDays;

    for(let index=0;index<days.length;index++){

        const next=days[index+1]
            ??days[0]+7;

        assert.ok(
            next-days[index]>=2
        );
    }
});


// Workout validation

test("Workout distances match the weekly total",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    const total=plan.workouts.reduce(
        (sum,workout)=>
            sum+workout.planned_distance_m,
        0
    );

    assert.equal(
        total,
        plan.totalDistanceM
    );
});


test("Rest days contain no workout steps",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    const restDays=plan.workouts.filter(
        workout=>workout.workout_type==="rest"
    );

    for(const workout of restDays){

        assert.equal(
            workout.planned_distance_m,
            0
        );

        assert.equal(
            workout.steps.length,
            0
        );
    }
});


test("Easy run steps match their scheduled distance",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    const runs=plan.workouts.filter(
        workout=>workout.workout_type==="easy"
    );

    for(const workout of runs){

        assert.equal(
            workout.steps.length,
            1
        );

        assert.equal(
            workout.steps[0].distance_m,
            workout.planned_distance_m
        );

        assert.ok(
            workout.steps[0].distance_m>0
        );
    }
});


test("Does not prescribe speed or heart-rate targets",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile
        )
    );

    for(const workout of plan.workouts){

        assert.ok(
            ["easy","rest"].includes(
                workout.workout_type
            )
        );

        for(const step of workout.steps){

            assert.equal(
                step.fastest_pace_seconds_per_km,
                null
            );

            assert.equal(
                step.slowest_pace_seconds_per_km,
                null
            );

            assert.equal(step.target_hr_min,null);

            assert.equal(step.target_hr_max,null);
        }
    }
});


// Race goal handling

test("Associates the draft with a future race goal",()=>{

    const plan=getPlan(
        generateTrainingDraft(
            baseline(),
            profile,
            {
                id:"race-goal-1",
                race_date:"2027-03-27",
            }
        )
    );

    assert.equal(
        plan.race_goal_id,
        "race-goal-1"
    );
});


test("Requires review when the race falls within the draft week",()=>{

    const result=generateTrainingDraft(
        baseline(),
        profile,
        {
            id:"race-goal-1",
            race_date:"2027-01-02",
        }
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


test("Rejects invalid race dates",()=>{

    const result=generateTrainingDraft(
        baseline(),
        profile,
        {
            id:"race-goal-1",
            race_date:"2027-02-30",
        }
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


// Missing or invalid data

test("Requires athlete settings",()=>{

    const result=generateTrainingDraft(
        baseline(),
        null
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


test("Requires sufficient running history",()=>{

    const emptyBaseline=buildTrainingBaseline(
        [],
        now
    );

    const result=generateTrainingDraft(
        emptyBaseline,
        profile
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


test("Rejects invalid running days",()=>{

    const result=generateTrainingDraft(
        baseline(),
        {
            ...profile,
            running_days:[0,8],
        }
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


test("Rejects a long-run day outside the preferred schedule",()=>{

    const result=generateTrainingDraft(
        baseline(),
        {
            ...profile,
            running_days:[1,4],
            long_run_day:7,
        }
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


test("Requires review after a period without recent running",()=>{

    const oldBaseline=buildTrainingBaseline(
        activities,
        new Date("2027-01-18T10:00:00+02:00")
    );

    const result=generateTrainingDraft(
        oldBaseline,
        profile
    );

    assert.equal(
        result.status,
        "review_required"
    );
});


// Deterministic behaviour

test("Generates identical drafts from identical inputs",()=>{

    const history=baseline();

    const first=generateTrainingDraft(
        history,
        profile
    );

    const second=generateTrainingDraft(
        history,
        profile
    );

    assert.deepEqual(first,second);
});


test("Preserves athlete settings without mutation",()=>{

    const original=structuredClone(
        profile
    );

    generateTrainingDraft(
        baseline(),
        profile
    );

    assert.deepEqual(
        profile,
        original
    );
});
