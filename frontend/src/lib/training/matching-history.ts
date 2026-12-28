import{ createClient } from "@/lib/supabase/server";

import{
    resolveTrainingMatches,
} from "./confirmed-matches";

import{
    reviewTrainingWeek,
} from "./weekly-review";

import type{
    ConfirmedWorkoutMatch,
} from "./confirmed-matches";

import type{
    MatchingPlan,
    MatchingActivity,
    MatchingResult,
} from "./matching";

import type{
    WeeklyTrainingReview,
} from "./weekly-review";


interface TrainingWeekData{
    activities:MatchingActivity[];
    confirmedMatches:ConfirmedWorkoutMatch[];
}


export interface TrainingWeekOverview{
    matches:MatchingResult;
    review:WeeklyTrainingReview;
}


// Retrieve the data required for both workout matching
// and the weekly training review.

export async function getTrainingWeekData(
    plan:MatchingPlan,
    now:Date=new Date()
):Promise<TrainingWeekData>{

    if(
        plan.status!=="active" &&
        plan.status!=="completed"
    ){

        throw new Error(
            "An approved training plan is required."
        );

    }


    const supabase=await createClient();

    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){

        throw new Error(
            "Authentication required."
        );

    }


    // Convert South African calendar dates
    // into UTC query boundaries.

    const start=new Date(
        `${plan.start_date}T00:00:00+02:00`
    );

    const end=new Date(
        `${plan.end_date}T00:00:00+02:00`
    );

    end.setTime(
        end.getTime()+24*60*60*1000
    );

    if(
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        end<=start ||
        !Number.isFinite(now.getTime())
    ){

        throw new Error(
            "Invalid training plan date range."
        );

    }


    // Retrieve permanent workout associations.

    const confirmedMatches:ConfirmedWorkoutMatch[]=[];

    const pageSize=500;

    let offset=0;

    while(true){

        const {data,error}=await supabase

            .from("workout_activity_matches")

            .select(`
                id,
                planned_workout_id,
                activity_id
            `)

            .eq("user_id",user.id)

            .order("id",{ascending:true})

            .range(
                offset,
                offset+pageSize-1
            );


        if(error){

            throw new Error(
                `Unable to retrieve confirmed matches: ${error.message}`
            );

        }

        const page=data??[];

        confirmedMatches.push(...page);

        if(page.length<pageSize){

            break;

        }

        offset+=pageSize;
    }


    // Retrieve recorded running activities.

    const activities:MatchingActivity[]=[];

    offset=0;

    while(true){

        const {data,error}=await supabase

            .from("activities")

            .select(`
                id,
                name,
                sport,
                started_at,
                distance_m,
                timer_time_seconds,
                moving_time_seconds,
                elapsed_time_seconds,
                average_heart_rate_bpm,
                max_heart_rate_bpm,
                source_metadata
            `)

            .eq("user_id",user.id)

            .eq("sport","running")

            .neq("source","demo")

            .gte(
                "started_at",
                start.toISOString()
            )

            .lt(
                "started_at",
                end.toISOString()
            )

            .lte(
                "started_at",
                now.toISOString()
            )

            .order("started_at",{ascending:true})

            .order("id",{ascending:true})

            .range(
                offset,
                offset+pageSize-1
            );


        if(error){

            throw new Error(
                `Unable to retrieve training activities: ${error.message}`
            );

        }

        const page=data??[];

        activities.push(...page);

        if(page.length<pageSize){

            break;

        }

        offset+=pageSize;
    }


    return{

        activities,

        confirmedMatches,

    };
}


// Retrieve provisional and confirmed workout matches.

export async function getTrainingWorkoutMatches(
    plan:MatchingPlan,
    now:Date=new Date()
):Promise<MatchingResult>{

    if(plan.status!=="active"){

        throw new Error(
            "An active training plan is required."
        );

    }

    const data=await getTrainingWeekData(
        plan,
        now
    );

    return resolveTrainingMatches(

        plan,

        data.activities,

        data.confirmedMatches,

        now

    );
}


// Retrieve a weekly training review.

export async function getWeeklyTrainingReview(
    plan:MatchingPlan,
    now:Date=new Date()
):Promise<WeeklyTrainingReview>{

    const data=await getTrainingWeekData(
        plan,
        now
    );

    return reviewTrainingWeek(

        plan,

        data.activities,

        data.confirmedMatches,

        now

    );
}


// Calculate matching and review results using
// the same retrieved data.

export async function getTrainingWeekOverview(
    plan:MatchingPlan,
    now:Date=new Date()
):Promise<TrainingWeekOverview>{

    if(plan.status!=="active"){

        throw new Error(
            "An active training plan is required."
        );

    }


    const data=await getTrainingWeekData(
        plan,
        now
    );


    const matches=resolveTrainingMatches(

        plan,

        data.activities,

        data.confirmedMatches,

        now

    );


    const review=reviewTrainingWeek(

        plan,

        data.activities,

        data.confirmedMatches,

        now

    );


    return{

        matches,

        review,

    };
}