import{ test } from "node:test";
import assert from "node:assert/strict";

import{
    calibrateEffort,
    buildEffortCalibration,
    scanCalibrationWindows,
} from "../frontend/src/lib/training/calibration.ts";

const now=new Date("2026-12-27T12:00:00Z");


// Generate a controlled synthetic steady run

function makeActivity(options={}){
    const {
        id="example-run",
        speed=3,
        heartRate=182,
        maxHr=210,
        restingHr=70,
        altitudeIncrease=0,
        heartRateIncrease=0,
        unstableSpeed=false,
    }=options;

    const samples=[];

    let distance=0;

    for(let second=0;second<=600;second+=5){
        if(second>0){
            const speedFactor=
                unstableSpeed&&second>200
                    ?1.5
                    :1;

            distance+=speed*speedFactor*5;
        }

        samples.push({
            elapsed_milliseconds:second*1000,

            distance_m:distance,

            heart_rate_bpm:
                heartRate+
                heartRateIncrease*(second/600),

            altitude_m:
                100+altitudeIncrease*(second/600),
        });
    }

    return{
        activityId:id,

        activityName:"Example steady run",

        startedAt:"2026-12-20T06:00:00Z",

        recordedMaxHeartRate:maxHr,

        recordedRestingHeartRate:restingHr,

        samples,

        efforts:[
            {
                durationSeconds:600,

                startElapsedMs:0,

                endElapsedMs:600000,

                distanceM:distance,

                averageSpeedMps:distance/600,

                paceSecondsPerKm:600000/distance,

                averageHeartRate:heartRate,

                heartRateCoverage:1,
            },
        ],
    };
}


// Steady effort calibration

test("Calibrates a stable submaximal effort",()=>{
    const activity=makeActivity();

    const result=calibrateEffort(
        activity,
        activity.efforts[0]
    );

    assert.ok(result!==null);

    assert.ok(
        Math.abs(
            result.heartRateReserveFraction-0.8
        )<0.000001
    );

    assert.ok(
        result.estimatedCapacity>30
    );
});


// Effort adjustment direction

test("Lower HR at the same speed produces a higher capacity estimate",()=>{
    const lower=makeActivity({
        heartRate:168,
    });

    const higher=makeActivity({
        heartRate:182,
    });

    const lowerResult=calibrateEffort(
        lower,
        lower.efforts[0]
    );

    const higherResult=calibrateEffort(
        higher,
        higher.efforts[0]
    );

    assert.ok(lowerResult!==null);
    assert.ok(higherResult!==null);

    assert.ok(
        lowerResult.estimatedCapacity>
        higherResult.estimatedCapacity
    );
});


// Unknown heart rate settings

test("Rejects missing maximum heart rate",()=>{
    const activity=makeActivity({
        maxHr:null,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// Excessive extrapolation

test("Rejects heart rates outside the calibration range",()=>{
    const activity=makeActivity({
        heartRate:120,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// High heart rate outside model range

test("Rejects efforts exceeding upper reserve limit",()=>{
    const activity=makeActivity({
        heartRate:205,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// Pace stability

test("Rejects unstable running speed",()=>{
    const activity=makeActivity({
        unstableSpeed:true,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// Heart rate stability

test("Rejects excessive heart rate variation",()=>{
    const activity=makeActivity({
        heartRate:165,
        heartRateIncrease:30,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// Elevation safeguard

test("Rejects sustained steep ascent",()=>{
    const activity=makeActivity({
        altitudeIncrease:100,
    });

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});


// Independent evidence

test("Requires three independent activities",()=>{
    const first=makeActivity({id:"run-1"});
    const second=makeActivity({id:"run-2"});

    const result=buildEffortCalibration(
        [first,second,first],
        now
    );

    assert.equal(
        result.status,
        "insufficient_data"
    );

    assert.equal(
        result.qualifyingActivities,
        2
    );

    assert.equal(
        result.estimatedCapacity,
        null
    );
});


// Multi-activity estimate

test("Builds a capacity estimate from independent runs",()=>{
    const activities=[
        makeActivity({id:"run-1"}),
        makeActivity({id:"run-2"}),
        makeActivity({id:"run-3"}),
    ];

    const result=buildEffortCalibration(
        activities,
        now
    );

    assert.equal(result.status,"available");

    assert.equal(
        result.qualifyingActivities,
        3
    );

    assert.ok(
        Number.isFinite(result.estimatedCapacity)
    );
});


// Historical activity exclusion

test("Excludes activities outside recent calibration window",()=>{
    const activity=makeActivity();

    activity.startedAt="2026-06-01T06:00:00Z";

    const result=buildEffortCalibration(
        [activity],
        now
    );

    assert.equal(result.activitiesAnalysed,0);

    assert.equal(
        result.status,
        "insufficient_data"
    );
});


// Missing altitude coverage

test("Rejects efforts without elevation measurements",()=>{
    const activity=makeActivity();

    activity.samples=activity.samples.map(sample=>({
        ...sample,
        altitude_m:null,
    }));

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );
});

// Search independently of the fastest effort extractor

test("Finds stable windows without supplied sustained efforts",()=>{
    const activity=makeActivity();

    activity.efforts=[];

    const result=scanCalibrationWindows(
        activity
    );

    assert.ok(result.windowsTested>0);

    assert.ok(result.acceptedWindows>0);

    assert.ok(result.bestEffort!==null);
});


// Recover suitable evidence outside a rejected fastest effort

test("Finds steady training after a rejected hard effort",()=>{
    const activity=makeActivity();

    const samples=[];

    let distance=0;

    for(let second=0;second<=1200;second+=5){
        const firstHalf=second<600;

        if(second>0){
            distance+=(firstHalf?3.6:3)*5;
        }

        samples.push({
            elapsed_milliseconds:second*1000,

            distance_m:distance,

            heart_rate_bpm:firstHalf?205:182,

            altitude_m:100,
        });
    }

    activity.samples=samples;

    assert.equal(
        calibrateEffort(
            activity,
            activity.efforts[0]
        ),
        null
    );

    const result=scanCalibrationWindows(
        activity
    );

    assert.ok(result.acceptedWindows>0);

    assert.ok(result.bestEffort!==null);

    assert.equal(
        result.bestEffort.durationSeconds,
        600
    );
});
