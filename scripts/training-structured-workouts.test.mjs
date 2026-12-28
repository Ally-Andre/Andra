import test from "node:test";

import assert from "node:assert/strict";

import{
    structureTrainingDraft,
} from "../frontend/src/lib/training/structured-workouts.ts";


function fixture(distances){

    return {

        race_goal_id:null,

        name:"Base training",

        start_date:"2026-12-28",

        end_date:"2027-01-03",

        status:"draft",

        totalDistanceM:distances.reduce(
            (sum,distance)=>sum+distance,
            0
        ),

        runningDays:distances.flatMap(
            (distance,index)=>
                distance>0?[index+1]:[]
        ),

        reasoning:[],

        workouts:distances.map(
            (distance,index)=>({

                scheduled_date:new Date(
                    Date.UTC(2026,11,28+index)
                ).toISOString().slice(0,10),

                week_number:1,

                workout_type:
                    distance>0?"easy":"rest",

                title:
                    distance>0?"Easy run":"Rest day",

                description:"",

                planned_distance_m:distance,

                planned_duration_seconds:null,

                status:"scheduled",

                steps:distance>0
                    ?[{

                        step_order:1,

                        step_type:"easy",

                        title:"Comfortable running",

                        distance_m:distance,

                        duration_seconds:null,

                        fastest_pace_seconds_per_km:null,

                        slowest_pace_seconds_per_km:null,

                        target_hr_min:null,

                        target_hr_max:null,

                        instructions:"",

                    }]
                    :[],
            })
        ),
    };
}


test("Creates preferred long run within existing volume",()=>{

    const base=fixture(
        [0,0,0,3400,0,0,3300]
    );

    const result=structureTrainingDraft(
        base,
        7,
        8000
    );

    assert.equal(
        result.workouts[6].workout_type,
        "long"
    );

    assert.equal(
        result.workouts[6].planned_distance_m,
        3400
    );

    assert.equal(
        result.totalDistanceM,
        6700
    );

    assert.equal(
        result.workouts.reduce(
            (sum,workout)=>
                sum+workout.planned_distance_m,
            0
        ),
        6700
    );

});


test("Preserves per-run limits when long run cannot be allocated",()=>{

    const base=fixture(
        [0,0,0,4000,0,0,4000]
    );

    const result=structureTrainingDraft(
        base,
        7,
        4000
    );

    assert.ok(
        result.workouts.every(
            workout=>
                workout.workout_type==="easy"||
                workout.workout_type==="rest"
        )
    );

});


test("Three running days include a shorter recovery run",()=>{

    const base=fixture(
        [0,2000,0,2000,0,0,2000]
    );

    const result=structureTrainingDraft(
        base,
        7,
        3000
    );

    assert.equal(
        result.workouts.filter(
            workout=>
                workout.workout_type==="recovery"
        ).length,
        1
    );

    assert.equal(
        result.workouts[6].workout_type,
        "long"
    );

    assert.deepEqual(
        result.runningDays,
        base.runningDays
    );

    for(const workout of result.workouts){

        if(workout.workout_type!=="rest"){

            assert.equal(
                workout.steps[0].distance_m,
                workout.planned_distance_m
            );

            assert.equal(
                workout.steps[0].target_hr_min,
                null
            );

            assert.equal(
                workout.steps[0].fastest_pace_seconds_per_km,
                null
            );

        }

    }

});


test("Does not add a long run to single-run schedule",()=>{

    const result=structureTrainingDraft(

        fixture(
            [0,0,0,0,0,0,3000]
        ),

        7,

        4000

    );

    assert.equal(
        result.workouts[6].workout_type,
        "easy"
    );

});


test("Does not mutate the base plan",()=>{

    const base=fixture(
        [0,2000,0,2000,0,0,2000]
    );

    const before=structuredClone(base);

    structureTrainingDraft(
        base,
        7,
        3000
    );

    assert.deepEqual(base,before);

});