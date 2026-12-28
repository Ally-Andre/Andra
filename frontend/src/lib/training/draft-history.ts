import{ createClient } from "@/lib/supabase/server";

import{
    generateTrainingDraft,
} from "./generator";

import type{
    DraftTrainingPlan,
} from "./generator";

import type{
    TrainingBaseline,
} from "./baseline";

import{
    calculateTrainingAdaptation,
    constrainAdaptiveProfile,
} from "./adaptation";

import type{
    AdaptationIntensity,
} from "./adaptation";

import{
    getHistoricalTrainingPlan,
} from "./historical-plans";

import{
    getTrainingWeekData,
} from "./matching-history";

import{
    reviewTrainingWeek,
} from "./weekly-review";

import{
    analyseActivityIntensity,
} from "./intensity";

import{
    structureTrainingDraft,
} from "./structured-workouts";

import type{
    StructuredGeneratorResult,
} from "./structured-workouts";


export async function getTrainingDraft(
    baseline:TrainingBaseline
):Promise<StructuredGeneratorResult>{

    const supabase=await createClient();

    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        throw new Error(
            "Authentication is required."
        );
    }


    const now=new Date(baseline.asOf);

    if(!Number.isFinite(now.getTime())){
        return {
            status:"review_required",
            reason:
                "The training baseline date is invalid.",
        };
    }


    const today=new Date(
        now.getTime()+2*60*60*1000
    ).toISOString().slice(0,10);


    const[
        profileResult,
        goalResult,
        unfinishedResult,
        completedResult,
    ]=await Promise.all([

        supabase
            .from("athlete_profiles")
            .select(`
                running_days,
                long_run_day,
                weekly_distance_m
            `)
            .eq("user_id",user.id)
            .maybeSingle(),

        supabase
            .from("race_goals")
            .select(`
                id,
                race_date
            `)
            .eq("user_id",user.id)
            .eq("is_primary",true)
            .maybeSingle(),

        supabase
            .from("training_plans")
            .select(`
                id,
                end_date
            `)
            .eq("user_id",user.id)
            .eq("status","active")
            .lt("end_date",today)
            .order("end_date",{ascending:false})
            .limit(1)
            .maybeSingle(),

        supabase
            .from("training_plans")
            .select(`
                id,
                end_date
            `)
            .eq("user_id",user.id)
            .eq("status","completed")
            .lt("end_date",today)
            .order("end_date",{ascending:false})
            .order("id",{ascending:false})
            .limit(1)
            .maybeSingle(),

    ]);


    if(profileResult.error){
        throw new Error(
            `Unable to retrieve athlete settings: ${profileResult.error.message}`
        );
    }

    if(goalResult.error){
        throw new Error(
            `Unable to retrieve race goal: ${goalResult.error.message}`
        );
    }

    if(unfinishedResult.error){
        throw new Error(
            `Unable to retrieve unfinished training weeks: ${unfinishedResult.error.message}`
        );
    }

    if(completedResult.error){
        throw new Error(
            `Unable to retrieve completed training history: ${completedResult.error.message}`
        );
    }


    // Require previous active weeks to be finalised.

    if(unfinishedResult.data){
        return {
            status:"review_required",
            reason:
                "A previous training week is awaiting final review. Open your training history and finalise that week before generating a new training draft.",
        };
    }


    const profile=profileResult.data;

    const goal=goalResult.data;

    const latestWeek=
        baseline.weeks[
            baseline.weeks.length-1
        ];


    // Generate the conservative base schedule.

    const baseResult=generateTrainingDraft(
        baseline,
        profile,
        goal
    );

    if(
        baseResult.status!=="available"||
        !profile
    ){
        return baseResult;
    }


    // Specialise workouts only after all base
    // and adaptive workload checks are complete.

    function finishDraft(
        plan:DraftTrainingPlan
    ):StructuredGeneratorResult{

        return {
            status:"available",

            plan:structureTrainingDraft(

                plan,

                profile?.long_run_day??null,

                latestWeek?.longestRunM??0

            ),
        };
    }


    const completedPlan=completedResult.data;


    // Initial structured training draft.

    if(!completedPlan){

        return finishDraft(
            baseResult.plan
        );

    }


    // Do not adapt using stale historical evidence.

    if(
        !latestWeek||
        completedPlan.end_date!==latestWeek.endDate
    ){

        return finishDraft({

            ...baseResult.plan,

            reasoning:[

                "The latest finalised training plan does not correspond to the most recent completed calendar week. A conservative base-training draft is used instead of stale adaptation evidence.",

                ...baseResult.plan.reasoning,

            ],

        });

    }


    const previousPlan=
        await getHistoricalTrainingPlan(
            completedPlan.id,
            now
        );


    if(
        !previousPlan||
        previousPlan.status!=="completed"
    ){

        return {
            status:"review_required",
            reason:
                "The completed training plan is unavailable. Please review your training history.",
        };

    }


    const data=await getTrainingWeekData(
        previousPlan,
        now
    );


    const weeklyReview=reviewTrainingWeek(
        previousPlan,
        data.activities,
        data.confirmedMatches,
        now
    );


    // Summarise recorded training intensity.

    const intensity:AdaptationIntensity={

        availableRuns:0,

        lowZoneDominantRuns:0,

        highZoneDominantRuns:0,

    };


    for(const activity of data.activities){

        const analysis=analyseActivityIntensity({

            id:activity.id,

            timer_time_seconds:
                activity.timer_time_seconds??null,

            average_heart_rate_bpm:
                activity.average_heart_rate_bpm??null,

            source_metadata:
                activity.source_metadata,

        });


        if(analysis.status!=="available"){
            continue;
        }


        intensity.availableRuns++;


        if(
            analysis.classification===
            "low_zone_dominant"
        ){
            intensity.lowZoneDominantRuns++;
        }


        if(
            analysis.classification===
            "high_zone_dominant"
        ){
            intensity.highZoneDominantRuns++;
        }

    }


    // Calculate the adaptive workload ceilings.

    const adaptation=calculateTrainingAdaptation(
        baseline,
        weeklyReview,
        intensity
    );


    if(adaptation.status==="review_required"){

        return {
            status:"review_required",
            reason:adaptation.reason,
        };

    }


    const adaptiveProfile=constrainAdaptiveProfile(
        profile,
        baseResult.plan,
        adaptation
    );


    const adaptedResult=generateTrainingDraft(
        baseline,
        adaptiveProfile,
        goal
    );


    if(adaptedResult.status!=="available"){
        return adaptedResult;
    }


    // Verify the original adaptive constraints.

    if(
        adaptedResult.plan.totalDistanceM>
            adaptation.maximumWeeklyDistanceM||

        adaptedResult.plan.runningDays.length>
            adaptation.maximumRunningDays
    ){

        return {
            status:"review_required",
            reason:
                "The proposed training draft exceeds its adaptive workload limits.",
        };

    }


    const previousDistance=
        weeklyReview.plannedDistanceM;

    const proposedDistance=
        adaptedResult.plan.totalDistanceM;


    const changePercent=(
        proposedDistance-previousDistance
    )/previousDistance*100;


    const changeDescription=

        proposedDistance<previousDistance

            ?`The proposed distance is ${Math.abs(changePercent).toFixed(1)}% lower than your previous training plan.`

            :proposedDistance>previousDistance

                ?`The proposed distance is ${changePercent.toFixed(1)}% higher than your previous training plan, within recently observed volume.`

                :"The proposed weekly distance is unchanged from your previous training plan.";


    // Workout specialisation does not change
    // the calculated weekly distance or frequency.

    return finishDraft({

        ...adaptedResult.plan,

        reasoning:[

            "This draft adapts to your latest finalised training week.",

            changeDescription,

            ...adaptation.reasoning,

            ...adaptedResult.plan.reasoning,

        ],

    });

}