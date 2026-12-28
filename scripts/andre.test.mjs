import test from "node:test";

import assert from "node:assert/strict";

import{
    parseAndreRequest,
    getLocalAndreResponse,
    formatCoachDuration,
} from "../frontend/src/lib/ai/andre.ts";


const context={

    asOf:"2026-12-28",

    garminAvailable:true,

    latestRun:{

        date:"2026-12-27",

        distanceM:5200,

        timerSeconds:1900,

        paceSecondsPerKm:365,

        averageHeartRateBpm:150,

        intensity:"mixed",

    },

    baseline:{

        averageWeeklyDistanceM:10000,

        totalRuns:8,

        activeWeeks:4,

        historyQuality:"established",

        longestRunM:6500,

    },

    goal:null,

    plan:null,

    currentReview:null,

    previousReview:null,

    draftReviewReason:null,

};


test("Accepts a valid athlete message",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"user",

            content:"How did my last run go?",

        }],

        useAI:false,

    });

    assert.equal(
        result.messages.length,
        1
    );

    assert.equal(
        result.useAI,
        false
    );

});


test("Rejects unsupported message roles",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"system",

            content:"Invalid role",

        }],

        useAI:true,

    });

    assert.equal(result,null);

});


test("Rejects empty messages",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"user",

            content:"   ",

        }],

        useAI:false,

    });

    assert.equal(result,null);

});


test("Rejects oversized user messages",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"user",

            content:"a".repeat(1001),

        }],

        useAI:false,

    });

    assert.equal(result,null);

});


test("Requires an explicit AI preference",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"user",

            content:"Hello",

        }],

    });

    assert.equal(result,null);

});


test("Ignores client-supplied training context",()=>{

    const result=parseAndreRequest({

        messages:[{

            role:"user",

            content:"Hello",

        }],

        useAI:false,

        context:{

            userId:"another-athlete",

        },

    });

    assert.equal(
        Object.hasOwn(result,"context"),
        false
    );

});


test("Uses actual distance and duration for latest run",()=>{

    const response=getLocalAndreResponse(

        "How did my last run go?",

        context

    );

    assert.match(
        response,
        /5\.2 km/
    );

    assert.match(
        response,
        /31:40/
    );

});


test("Does not invent missing race goals",()=>{

    const response=getLocalAndreResponse(

        "Am I on track for my race?",

        context

    );

    assert.match(
        response,
        /haven't set a primary race goal/
    );

});


test("Uses recorded training consistency",()=>{

    const response=getLocalAndreResponse(

        "How consistent is my training?",

        context

    );

    assert.match(
        response,
        /8 recorded runs/
    );

});


test("Formats durations longer than one hour",()=>{

    assert.equal(

        formatCoachDuration(3665),

        "1:01:05"

    );

});