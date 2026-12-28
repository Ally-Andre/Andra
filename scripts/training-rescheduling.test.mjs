import test from "node:test";

import assert from "node:assert/strict";

import{
    suggestWorkoutReschedule,
} from "../frontend/src/lib/training/rescheduling.ts";


const now=new Date(
    "2026-12-31T11:00:00Z"
);


function plan(){

    return{

        id:"plan",

        start_date:"2026-12-28",

        end_date:"2027-01-03",

        status:"active",

        workouts:Array.from(
            {length:7},
            (_,index)=>({

                id:String(index),

                scheduled_date:new Date(

                    Date.UTC(
                        2026,
                        11,
                        28+index
                    )

                ).toISOString().slice(0,10),

                workout_type:

                    index===1||index===6

                        ?"easy"

                        :"rest",

                title:

                    index===1||index===6

                        ?"Easy run"

                        :"Rest",

                planned_distance_m:

                    index===1||index===6

                        ?3000

                        :0,

                status:"scheduled",

            })
        ),

    };

}


test("Suggests an eligible future preferred day",()=>{

    const result=suggestWorkoutReschedule(

        plan(),

        [],

        [],

        [2,5,7],

        now

    );


    assert.equal(
        result.status,
        "available"
    );

    assert.equal(
        result.workout.id,
        "1"
    );

    assert.equal(
        result.restDay.id,
        "4"
    );

});


test("Never moves matched workouts",()=>{

    const result=suggestWorkoutReschedule(

        plan(),

        [],

        [{
            planned_workout_id:"1",
        }],

        [5],

        now

    );

    assert.equal(
        result.status,
        "unavailable"
    );

});


test("Does not move a workout with recorded running on its original date",()=>{

    const result=suggestWorkoutReschedule(

        plan(),

        [{
            started_at:"2026-12-29T04:00:00Z",
        }],

        [],

        [5],

        now

    );

    assert.equal(
        result.status,
        "unavailable"
    );

});


test("Does not move a workout adjacent to an existing scheduled run",()=>{

    const result=suggestWorkoutReschedule(

        plan(),

        [],

        [],

        [6],

        now

    );

    assert.equal(
        result.status,
        "unavailable"
    );

});


test("Does not move a workout onto an unpreferred day",()=>{

    const result=suggestWorkoutReschedule(

        plan(),

        [],

        [],

        [2,7],

        now

    );

    assert.equal(
        result.status,
        "unavailable"
    );

});


test("Never moves today's workout",()=>{

    const earlier=new Date(
        "2026-12-29T11:00:00Z"
    );

    const result=suggestWorkoutReschedule(

        plan(),

        [],

        [],

        [5],

        earlier

    );

    assert.equal(
        result.status,
        "unavailable"
    );

});


test("Does not change the input plan",()=>{

    const original=plan();

    const before=structuredClone(original);


    suggestWorkoutReschedule(

        original,

        [],

        [],

        [5],

        now

    );


    assert.deepEqual(
        original,
        before
    );

});