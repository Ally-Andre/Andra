import type{
    createClient,
} from "@/lib/supabase/server";

import{
    getTrainingBaseline,
} from "@/lib/training/history";

import{
    getTrainingDraft,
} from "@/lib/training/draft-history";

import{
    getSavedTrainingPlan,
} from "@/lib/training/saved-plans";

import{
    getHistoricalTrainingPlan,
} from "@/lib/training/historical-plans";

import{
    getWeeklyTrainingReview,
} from "@/lib/training/matching-history";

import{
    analyseActivityIntensity,
} from "@/lib/training/intensity";

import{
    getAutomaticPerformanceContext,
} from "@/lib/training/automatic-history";

import{
    predictRaceTime,
} from "@/lib/training/fitness";

import type{
    AndreContext,
} from "./andre";


type SupabaseClient=Awaited<
    ReturnType<typeof createClient>
>;


interface ContextPlan{

    start_date:string;

    end_date:string;

    workouts:{

        scheduled_date:string;

        workout_type:string;

        planned_distance_m:number|null;

        status:string;

    }[];

}


// Use the same race distances as Predictions.

const raceDistances=[

    5000,

    10000,

    21097.5,

    42195,

];


function calendarDate(date:Date){

    return new Date(

        date.getTime()+2*60*60*1000

    ).toISOString().slice(0,10);

}


// Retrieve an observed-performance race equivalent
// using the same model as the Predictions page.

async function getRaceEquivalent(
    supabase:SupabaseClient,
    userId:string,
    distanceM:number,
    now:Date
):Promise<number|null>{

    if(
        !Number.isFinite(distanceM) ||

        distanceM<=0
    ){

        return null;

    }


    // Apply the same distance-matching tolerance
    // as the existing Predictions interface.

    const raceDistance=raceDistances.find(

        distance=>

            Math.abs(distanceM-distance)<=
                distance*0.005

    );


    if(raceDistance===undefined){

        return null;

    }


    try{

        const performance=await getAutomaticPerformanceContext(

            supabase,

            userId,

            now

        );


        const estimate=performance.estimate;


        if(
            estimate.status!=="available" ||

            estimate.observedVdot===null ||

            !Number.isFinite(
                estimate.observedVdot
            ) ||

            estimate.observedVdot<=0
        ){

            return null;

        }


        const equivalent=predictRaceTime(

            raceDistance,

            estimate.observedVdot

        );


        if(
            equivalent===null ||

            !Number.isFinite(equivalent) ||

            equivalent<=0
        ){

            return null;

        }


        return equivalent;

    }catch{

        // Coaching remains available even if
        // performance evidence cannot be retrieved.

        console.error(
            "Unable to retrieve Andre race equivalent."
        );


        return null;

    }
}


// Summarise the athlete's saved or proposed plan.

function summarisePlan(
    plan:ContextPlan,
    status:"active"|"draft"|"proposed",
    reasoning:string[]=[]
):NonNullable<AndreContext["plan"]>{

    const workouts=plan.workouts.map(
        workout=>({

            date:workout.scheduled_date,

            type:workout.workout_type,

            distanceM:workout.planned_distance_m,

            status:workout.status,

        })
    );


    return{

        status,

        startDate:plan.start_date,

        endDate:plan.end_date,

        totalDistanceM:workouts.reduce(

            (total,workout)=>

                total+(workout.distanceM??0),

            0

        ),

        runningDays:new Set(

            workouts

                .filter(workout=>

                    workout.type!=="rest" &&

                    workout.status!=="cancelled"

                )

                .map(workout=>workout.date)

        ).size,

        workouts,

        reasoning,

    };

}


// Retrieve the authenticated athlete's training context.
//
// The caller obtains userId from authenticated
// Supabase session data.

export async function getAndreContext(
    supabase:SupabaseClient,
    userId:string,
    now:Date=new Date()
):Promise<AndreContext>{

    const today=calendarDate(now);


    // Retrieve the athlete's existing data.

    const[

        baseline,

        savedPlan,

        activityResult,

        goalResult,

        garminResult,

        completedResult,

    ]=await Promise.all([

        getTrainingBaseline(now),

        getSavedTrainingPlan(now),


        supabase

            .from("activities")

            .select(`
                id,
                started_at,
                distance_m,
                timer_time_seconds,
                average_heart_rate_bpm,
                source_metadata
            `)

            .eq("user_id",userId)

            .eq("sport","running")

            .neq("source","demo")

            .lte(
                "started_at",
                now.toISOString()
            )

            .order("started_at",{
                ascending:false,
            })

            .order("id",{
                ascending:false,
            })

            .limit(1)

            .maybeSingle(),


        supabase

            .from("race_goals")

            .select(`
                distance_m,
                race_date,
                target_time_seconds
            `)

            .eq("user_id",userId)

            .eq("is_primary",true)

            .maybeSingle(),


        supabase

            .from("activities")

            .select("id")

            .eq("user_id",userId)

            .eq("source","garmin")

            .eq("sport","running")

            .limit(1)

            .maybeSingle(),


        supabase

            .from("training_plans")

            .select("id")

            .eq("user_id",userId)

            .eq("status","completed")

            .lt("end_date",today)

            .order("end_date",{
                ascending:false,
            })

            .order("id",{
                ascending:false,
            })

            .limit(1)

            .maybeSingle(),

    ]);


    if(
        activityResult.error ||

        goalResult.error ||

        garminResult.error ||

        completedResult.error
    ){

        throw new Error(
            "Unable to retrieve Andre training context."
        );

    }


    // Begin retrieving the race equivalent while
    // processing the other training information.

    const raceGoal=goalResult.data;


    const equivalentPromise=

        raceGoal

            ?getRaceEquivalent(

                supabase,

                userId,

                raceGoal.distance_m,

                now

            )

            :Promise.resolve(null);


    // Summarise the latest recorded activity.

    const activity=activityResult.data;

    let latestRun:AndreContext["latestRun"]=null;


    if(activity){

        const distance=activity.distance_m;

        const timer=activity.timer_time_seconds;


        const pace=

            distance!==null &&

            timer!==null &&

            Number.isFinite(distance) &&

            Number.isFinite(timer) &&

            distance>0 &&

            timer>0

                ?timer/(distance/1000)

                :null;


        const intensity=analyseActivityIntensity({

            id:activity.id,

            timer_time_seconds:timer,

            average_heart_rate_bpm:
                activity.average_heart_rate_bpm,

            source_metadata:
                activity.source_metadata,

        });


        latestRun={

            date:calendarDate(
                new Date(activity.started_at)
            ),

            distanceM:distance,

            timerSeconds:timer,

            paceSecondsPerKm:pace,

            averageHeartRateBpm:
                activity.average_heart_rate_bpm,

            intensity:

                intensity.status==="available"

                    ?intensity.classification
                        .replaceAll("_"," ")

                    :null,

        };

    }


    // Retrieve the active, saved or proposed plan.

    let plan:AndreContext["plan"]=null;

    let draftReviewReason:string|null=null;

    let currentReview:AndreContext["currentReview"]=null;


    if(savedPlan){

        plan=summarisePlan(

            savedPlan,

            savedPlan.status==="active"

                ?"active"

                :"draft"

        );


        if(savedPlan.status==="active"){

            const review=await getWeeklyTrainingReview(

                savedPlan,

                now

            );


            currentReview={

                planned:review.workouts.planned,

                confirmed:review.workouts.confirmed,

                recordedDistanceM:
                    review.recordedDistanceM,

                unconfirmedRuns:
                    review.unconfirmedRuns,

            };

        }

    }else{

        const generated=await getTrainingDraft(
            baseline
        );


        if(generated.status==="available"){

            plan=summarisePlan(

                generated.plan,

                "proposed",

                generated.plan.reasoning

            );

        }else{

            draftReviewReason=generated.reason;

        }

    }


    // Summarise the previous finalised training week.

    let previousReview:AndreContext["previousReview"]=null;


    if(completedResult.data){

        const completedPlan=await getHistoricalTrainingPlan(

            completedResult.data.id,

            now

        );


        if(completedPlan?.status==="completed"){

            const review=await getWeeklyTrainingReview(

                completedPlan,

                now

            );


            previousReview={

                startDate:review.startDate,

                endDate:review.endDate,

                planned:review.workouts.planned,

                confirmed:review.workouts.confirmed,

                skipped:review.workouts.skipped,

                plannedDistanceM:
                    review.plannedDistanceM,

                recordedDistanceM:
                    review.recordedDistanceM,

            };

        }

    }


    // Retrieve the existing model's race equivalent.

    const equivalentSeconds=await equivalentPromise;


    // Return only the selected training summary.
    //
    // Do not expose raw Garmin metadata,
    // GPS coordinates or account identifiers.

    return{

        asOf:today,

        garminAvailable:
            garminResult.data!==null,

        latestRun,

        baseline:{

            averageWeeklyDistanceM:
                baseline.averageWeeklyDistanceM,

            totalRuns:
                baseline.totalRuns,

            activeWeeks:
                baseline.activeWeeks,

            historyQuality:
                baseline.historyQuality,

            longestRunM:
                baseline.longestRunM,

        },

        goal:

            raceGoal

                ?{

                    distanceM:
                        raceGoal.distance_m,

                    raceDate:
                        raceGoal.race_date,

                    targetSeconds:
                        raceGoal.target_time_seconds,

                    equivalentSeconds,

                }

                :null,

        plan,

        currentReview,

        previousReview,

        draftReviewReason,

    };
}