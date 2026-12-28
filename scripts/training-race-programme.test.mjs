import test from "node:test";
import assert from "node:assert/strict";

import{
    buildRaceProgramme,
} from "../frontend/src/lib/training/race-programme.ts";


const seed={
    start_date:"2026-12-28",
    end_date:"2027-01-03",

    workouts:Array.from(
        {length:7},
        (_,index)=>({

            scheduled_date:new Date(
                Date.UTC(2026,11,28+index)
            ).toISOString().slice(0,10),

            workout_type:
                index===3||index===6
                    ?"easy"
                    :"rest",

            planned_distance_m:
                index===3
                    ?3400
                    :index===6
                        ?3300
                        :0,
        })
    ),
};


const goal={
    race_date:"2027-01-31",
    distance_m:10000,
};


function weeks(){

    const result=buildRaceProgramme(
        seed,
        goal
    );

    assert.equal(result.status,"available");

    return result.weeks;
}


test("Schedules every calendar date through race day",()=>{

    const result=weeks();

    assert.equal(result.length,5);

    assert.equal(
        result[0].startDate,
        seed.start_date
    );

    assert.equal(
        result.at(-1).endDate,
        goal.race_date
    );

    assert.equal(
        result.flatMap(week=>week.days).length,
        35
    );
});


test("Preserves the starting week's distances and dates",()=>{

    const first=weeks()[0];

    assert.equal(
        first.trainingDistanceM,
        6700
    );

    assert.deepEqual(
        first.days.map(day=>day.distanceM),

        seed.workouts.map(
            workout=>workout.planned_distance_m
        )
    );
});


test("Never increases projected training volume or frequency",()=>{

    for(const week of weeks()){

        assert.ok(
            week.trainingDistanceM<=6700
        );

        assert.ok(
            week.days.filter(
                day=>day.type==="easy"
            ).length<=2
        );

        assert.ok(
            week.days.filter(
                day=>day.type==="easy"
            ).every(
                day=>day.distanceM<=3400
            )
        );
    }
});


test("Uses the starting week's running days",()=>{

    const preparation=weeks()[1];

    assert.deepEqual(
        preparation.days.map(
            day=>day.distanceM
        ),

        [0,0,0,3400,0,0,3300]
    );
});


test("Reduces provisional workload before the race",()=>{

    const result=weeks();

    assert.equal(
        result[3].phase,
        "reduced_volume"
    );

    assert.equal(
        result[3].trainingDistanceM,
        4900
    );

    assert.equal(
        result[4].phase,
        "race_week"
    );

    assert.ok(
        result[4].trainingDistanceM<=3350
    );
});


test("Race is a separate event, not training volume",()=>{

    const week=weeks().at(-1);

    assert.deepEqual(
        week.days.at(-1),
        {
            date:goal.race_date,
            type:"race",
            distanceM:10000,
        }
    );

    assert.equal(
        week.trainingDistanceM,
        1700
    );
});


test("Handles a midweek race without scheduling after it",()=>{

    const result=buildRaceProgramme(
        seed,
        {
            ...goal,
            race_date:"2027-01-22",
        }
    );

    assert.equal(
        result.status,
        "available"
    );

    const days=result.weeks.at(-1).days;

    assert.equal(
        days.at(-1).type,
        "race"
    );

    assert.equal(
        days.at(-2).type,
        "rest"
    );

    assert.equal(days.length,5);
});


test("Rejects a race within the starting week",()=>{

    assert.equal(
        buildRaceProgramme(
            seed,
            {
                ...goal,
                race_date:"2027-01-03",
            }
        ).status,

        "review_required"
    );
});


test("Rejects invalid dates, distances and duplicate workouts",()=>{

    assert.equal(
        buildRaceProgramme(
            seed,
            {
                ...goal,
                race_date:"2027-02-30",
            }
        ).status,

        "review_required"
    );

    assert.equal(
        buildRaceProgramme(
            seed,
            {
                ...goal,
                distance_m:0,
            }
        ).status,

        "review_required"
    );

    assert.equal(
        buildRaceProgramme(
            {
                ...seed,
                workouts:[
                    ...seed.workouts,
                    seed.workouts[0],
                ],
            },
            goal
        ).status,

        "review_required"
    );
});


test("Does not alter the starting schedule",()=>{

    const before=structuredClone(seed);

    buildRaceProgramme(
        seed,
        goal
    );

    assert.deepEqual(
        seed,
        before
    );
});