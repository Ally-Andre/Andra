import type{
    TrainingBaseline,
} from "./baseline";

import type{
    WeeklyTrainingReview,
} from "./weekly-review";

import type{
    GeneratorProfile,
    DraftTrainingPlan,
} from "./generator";


// Recorded intensity evidence.

export interface AdaptationIntensity{
    availableRuns:number;
    lowZoneDominantRuns:number;
    highZoneDominantRuns:number;
}


// Adaptive decision.

export type AdaptationDecision=
    |{
        status:"available";

        direction:
            |"reduce"
            |"maintain"
            |"progress";

        maximumWeeklyDistanceM:number;

        maximumRunningDays:number;

        reasoning:string[];
    }
    |{
        status:"review_required";

        reason:string;
    };


function review(reason:string):AdaptationDecision{

    return{
        status:"review_required",
        reason,
    };

}


function validCount(value:number){

    return (
        Number.isSafeInteger(value) &&
        value>=0
    );

}


function validPositive(value:number){

    return (
        Number.isFinite(value) &&
        value>0
    );

}


// Determine adaptive limits for the next training draft.
//
// This function uses application heuristics.
// It does not estimate physiological recovery
// or guarantee that progression is appropriate.

export function calculateTrainingAdaptation(
    baseline:TrainingBaseline,
    week:WeeklyTrainingReview,
    intensity:AdaptationIntensity
):AdaptationDecision{

    const latest=baseline.weeks[
        baseline.weeks.length-1
    ];


    // Only adapt using the latest completed week.

    if(
        !latest ||

        week.status!=="closed" ||

        week.startDate!==latest.startDate ||

        week.endDate!==latest.endDate
    ){

        return review(
            "A review of the latest completed training week is required."
        );

    }


    const counts=week.workouts;


    // Validate the evidence.

    if(
        !Object.values(counts).every(validCount) ||

        ![
            week.recordedRuns,
            week.runningDays,
            week.unconfirmedRuns,
            week.missingDistanceRuns,
            week.missingPlannedDistances,
            week.missingConfirmedActivities,
            intensity.availableRuns,
            intensity.lowZoneDominantRuns,
            intensity.highZoneDominantRuns,
        ].every(validCount)
    ){

        return review(
            "The weekly evidence contains invalid measurements."
        );

    }


    // Require all planned workouts to have
    // a resolved completion status.

    if(
        counts.planned===0 ||

        counts.confirmed+counts.skipped!==counts.planned ||

        counts.completedWithoutMatch>0 ||

        counts.upcoming>0 ||

        counts.awaitingRun>0 ||

        counts.noRecordedRun>0 ||

        counts.needsReview>0 ||

        week.missingDistanceRuns>0 ||

        week.missingPlannedDistances>0 ||

        week.missingConfirmedActivities>0
    ){

        return review(
            "Resolve incomplete workout or distance evidence before adapting the plan."
        );

    }


    // Require meaningful completed running evidence.

    if(
        !validPositive(week.plannedDistanceM) ||

        !validPositive(week.recordedDistanceM) ||

        !validPositive(latest.distanceM) ||

        !validPositive(baseline.averageWeeklyDistanceM) ||

        counts.confirmed===0 ||

        week.runningDays===0
    ){

        return review(
            "There is insufficient completed training evidence for automatic adaptation."
        );

    }


    // Verify consistency between the reviewed week
    // and independently calculated running baseline.

    if(
        week.recordedRuns!==latest.runCount ||

        week.runningDays!==latest.runningDayCount ||

        week.runningDays>week.recordedRuns ||

        week.unconfirmedRuns+counts.confirmed!==
            week.recordedRuns ||

        Math.abs(
            week.recordedDistanceM-latest.distanceM
        )>1 ||

        intensity.availableRuns>week.recordedRuns ||

        intensity.lowZoneDominantRuns+
            intensity.highZoneDominantRuns>
                intensity.availableRuns
    ){

        return review(
            "The reviewed week and running baseline do not agree. Refresh your activity data."
        );

    }


    // Calculate observed workload and completion.

    const planned=week.plannedDistanceM;

    const actual=week.recordedDistanceM;

    const completion=
        counts.confirmed/counts.planned;

    const adherence=
        actual/planned;


    const reasoning:string[]=[

        `Previous week: ${counts.confirmed} of ${counts.planned} planned workouts confirmed.`,

        `Recorded weekly distance: ${(actual/1000).toFixed(1)} km, including unmatched runs.`,

    ];


    // Start from the lower of planned
    // and recorded weekly distance.

    let limit=Math.min(
        planned,
        actual
    );


    // Conservative reduction.
    //
    // The 85% threshold and 10% reduction are
    // initial software heuristics.

    if(
        completion<1 ||

        adherence<0.85 ||

        intensity.highZoneDominantRuns>0
    ){

        limit*=0.9;


        if(
            completion<1 ||
            adherence<0.85
        ){

            reasoning.push(
                "Missed workouts or lower recorded volume call for a more conservative draft."
            );

        }


        if(intensity.highZoneDominantRuns>0){

            reasoning.push(
                "High-zone dominant running was recorded. A conservative reduction is applied instead of progression."
            );

        }

    }


    // Consider cautious progression only when
    // the available evidence is consistent.
    //
    // Progression is relative to the previous plan,
    // and never exceeds recently observed volume.

    else if(
        counts.cancelled===0 &&

        week.unconfirmedRuns===0 &&

        baseline.historyQuality==="established" &&

        intensity.availableRuns===week.recordedRuns &&

        intensity.lowZoneDominantRuns===week.recordedRuns &&

        adherence>=1 &&

        adherence<=1.1
    ){

        limit=Math.min(
            planned*1.05,
            actual
        );


        reasoning.push(
            "Consistent completion and low-zone dominant evidence permit consideration of a small increase within observed volume."
        );

    }


    // Otherwise maintain the current workload ceiling.

    else{

        reasoning.push(
            "The available evidence does not justify automatic progression."
        );

    }


    // Additional recorded runs contribute to actual
    // volume but must not justify progression.

    if(week.unconfirmedRuns>0){

        reasoning.push(
            "Additional unmatched running is included in recorded volume but does not justify increasing the plan."
        );

    }


    // Missing intensity evidence is not evidence
    // of low intensity or sufficient recovery.

    if(intensity.availableRuns<week.recordedRuns){

        reasoning.push(
            "Some intensity measurements are unavailable. No progression is permitted."
        );

    }


    // Preserve the historical weekly volume ceiling.

    const maximumWeeklyDistanceM=Math.floor(

        Math.min(
            limit,
            baseline.averageWeeklyDistanceM
        )/100

    )*100;


    // Do not automatically increase running frequency.

    const maximumRunningDays=Math.min(

        counts.planned,

        week.runningDays,

        3

    );


    if(
        maximumWeeklyDistanceM<500 ||

        maximumRunningDays<1
    ){

        return review(
            "The calculated workload is too small for automatic scheduling."
        );

    }


    const direction=

        maximumWeeklyDistanceM<planned

            ?"reduce"

            :maximumWeeklyDistanceM>planned

                ?"progress"

                :"maintain";


    reasoning.push(
        "Volume and running frequency remain limited by recent recorded training."
    );


    return{

        status:"available",

        direction,

        maximumWeeklyDistanceM,

        maximumRunningDays,

        reasoning,

    };
}


// Apply the adaptive limits to a temporary copy
// of the athlete's generator settings.
//
// Saved athlete preferences are never modified.

export function constrainAdaptiveProfile(
    profile:GeneratorProfile,
    basePlan:DraftTrainingPlan,
    decision:Extract<
        AdaptationDecision,
        {status:"available"}
    >
):GeneratorProfile{

    const maximumDays=Math.min(

        decision.maximumRunningDays,

        basePlan.runningDays.length,

        Math.floor(
            decision.maximumWeeklyDistanceM/500
        )

    );


    // Retain the preferred long-run day if it
    // is already available in the base schedule.

    const preferredDay=profile.long_run_day;


    const selectedDays=[...basePlan.runningDays]

        .sort((first,second)=>{

            if(first===preferredDay){

                return -1;

            }

            if(second===preferredDay){

                return 1;

            }

            return first-second;

        })

        .slice(0,maximumDays)

        .sort(
            (first,second)=>first-second
        );


    return{

        ...profile,

        running_days:selectedDays,

        long_run_day:

            preferredDay!==null &&
            selectedDays.includes(preferredDay)

                ?preferredDay

                :null,

        weekly_distance_m:Math.min(

            decision.maximumWeeklyDistanceM,

            profile.weekly_distance_m??Infinity

        ),

    };
}
