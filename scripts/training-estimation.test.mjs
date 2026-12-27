import test from "node:test";
import assert from "node:assert/strict";

import{
    buildAutomaticEstimate,
} from "../frontend/src/lib/training/estimation.ts";

import{
    calculateVdot,
} from "../frontend/src/lib/training/fitness.ts";


const now=new Date(
    "2026-12-27T12:00:00+02:00"
);


function activity(id,date,distance,duration=1200){
    return {
        activityId:id,

        activityName:`Example activity ${id}`,

        startedAt:`${date}T06:00:00+02:00`,

        efforts:[
            {
                durationSeconds:duration,

                startElapsedMs:0,

                endElapsedMs:duration*1000,

                distanceM:distance,

                averageSpeedMps:distance/duration,

                paceSecondsPerKm:
                    duration/(distance/1000),

                averageHeartRate:165,

                heartRateCoverage:1,
            },
        ],
    };
}


const activities=[
    activity("1","2026-12-15",3400),
    activity("2","2026-12-19",3500),
    activity("3","2026-12-22",3600),
    activity("4","2026-12-24",3700),
];


test("Automatically estimates observed performance",()=>{
    const result=buildAutomaticEstimate(
        activities,
        calculateVdot,
        now
    );

    assert.equal(result.status,"available");

    assert.ok(result.observedVdot!==null);

    assert.equal(result.evidence.length,3);

    assert.equal(result.activitiesAnalysed,4);
});


test("Uses the median of the strongest three activities",()=>{
    const result=buildAutomaticEstimate(
        activities,
        calculateVdot,
        now
    );

    assert.equal(
        result.observedVdot,
        calculateVdot(3600,1200)
    );
});


test("Rejects insufficient independent activities",()=>{
    const result=buildAutomaticEstimate(
        activities.slice(0,2),
        calculateVdot,
        now
    );

    assert.equal(
        result.status,
        "insufficient_data"
    );

    assert.equal(result.observedVdot,null);
});


test("Excludes duplicate activity evidence",()=>{
    const result=buildAutomaticEstimate(
        [
            activities[0],
            activities[0],
            activities[1],
        ],
        calculateVdot,
        now
    );

    assert.equal(result.activitiesAnalysed,2);

    assert.equal(result.observedVdot,null);
});


test("Excludes activities outside the recent window",()=>{
    const result=buildAutomaticEstimate(
        [
            ...activities,

            activity(
                "old",
                "2026-11-06",
                4500
            ),
        ],
        calculateVdot,
        now
    );

    assert.equal(result.activitiesAnalysed,4);

    assert.ok(
        !result.evidence.some(
            item=>item.activityId==="old"
        )
    );
});


test("Excludes future activities",()=>{
    const result=buildAutomaticEstimate(
        [
            ...activities,

            activity(
                "future",
                "2026-12-28",
                4500
            ),
        ],
        calculateVdot,
        now
    );

    assert.equal(result.activitiesAnalysed,4);
});


test("Does not use short interval efforts",()=>{
    const result=buildAutomaticEstimate(
        [
            activity("1","2026-12-15",600,180),
            activity("2","2026-12-19",600,180),
            activity("3","2026-12-22",600,180),
        ],
        calculateVdot,
        now
    );

    assert.equal(result.qualifyingActivities,0);

    assert.equal(result.observedVdot,null);
});


test("Preserves effort heart rate measurements",()=>{
    const result=buildAutomaticEstimate(
        activities,
        calculateVdot,
        now
    );

    assert.equal(
        result.evidence[0].averageHeartRate,
        165
    );

    assert.equal(
        result.evidence[0].heartRateCoverage,
        1
    );
});


test("Handles empty running history",()=>{
    const result=buildAutomaticEstimate(
        [],
        calculateVdot,
        now
    );

    assert.equal(result.activitiesAnalysed,0);

    assert.equal(result.observedVdot,null);
});