import{ createClient } from "@/lib/supabase/server";
import type{
    StructuredTrainingPlan,
} from "./structured-workouts";

// Identify the exact schedule reviewed by the athlete.
export function draftSignature(
    plan:StructuredTrainingPlan
){
    return JSON.stringify({
        startDate:plan.start_date,
        endDate:plan.end_date,
        raceGoalId:plan.race_goal_id,
        workouts:plan.workouts.map(
            workout=>({
                date:workout.scheduled_date,
                type:workout.workout_type,
                distance:workout.planned_distance_m,
            })
        ),
    });
}

// Retrieve the current or upcoming saved plan.
export async function getSavedTrainingPlan(
    now:Date=new Date()
){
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

    const today=new Date(
        now.getTime()+2*60*60*1000
    ).toISOString().slice(0,10);

    // Prefer active plans over saved drafts.
    const{
        data:plan,
        error:planError,
    }=await supabase
        .from("training_plans")
        .select(`
            id,
            name,
            race_goal_id,
            start_date,
            end_date,
            status
        `)
        .eq("user_id",user.id)
        .in("status",["draft","active"])
        .gte("end_date",today)
        .order("status",{ascending:true})
        .order("start_date",{ascending:true})
        .order("id",{ascending:true})
        .limit(1)
        .maybeSingle();

    if(planError){
        throw new Error(
            `Unable to retrieve saved plan: ${planError.message}`
        );
    }

    if(!plan){
        return null;
    }

    // Retrieve the saved daily workouts.
    const{
        data:workouts,
        error:workoutError,
    }=await supabase
        .from("planned_workouts")
        .select(`
            id,
            scheduled_date,
            week_number,
            workout_type,
            title,
            description,
            planned_distance_m,
            planned_duration_seconds,
            status
        `)
        .eq("user_id",user.id)
        .eq("training_plan_id",plan.id)
        .order("scheduled_date",{ascending:true})
        .order("id",{ascending:true});

    if(workoutError){
        throw new Error(
            `Unable to retrieve planned workouts: ${workoutError.message}`
        );
    }

    if(!workouts||workouts.length===0){
        throw new Error(
            "The saved plan does not contain workouts."
        );
    }

    return {
        ...plan,
        workouts,
    };
}

export type SavedTrainingPlan=NonNullable<
    Awaited<ReturnType<typeof getSavedTrainingPlan>>
>;

// Save using the structured transactional function.
export async function persistTrainingDraft(
    plan:StructuredTrainingPlan
){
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

    const{data,error}=await supabase.rpc(
        "save_structured_training_draft",
        {
            p_start_date:plan.start_date,
            p_race_goal_id:plan.race_goal_id,
            p_distances:plan.workouts.map(
                workout=>workout.planned_distance_m
            ),
            p_workout_types:plan.workouts.map(
                workout=>workout.workout_type
            ),
        }
    );

    if(error){
        throw new Error(
            `Unable to save training draft: ${error.message}`
        );
    }

    const result=data?.[0];

    if(!result||!result.plan_id){
        throw new Error(
            "No saved plan was returned."
        );
    }

    if(
        result.status!=="saved"&&
        result.status!=="existing_plan"
    ){
        throw new Error(
            "Unexpected training draft response."
        );
    }

    return result;
}