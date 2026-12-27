import{ createClient } from "@/lib/supabase/server";

import{
    generateTrainingDraft,
} from "./generator";

import type{
    GeneratorResult,
} from "./generator";

import type{
    TrainingBaseline,
} from "./baseline";


// Retrieve the athlete's settings and generate
// a draft using the existing running baseline.

export async function getTrainingDraft(
    baseline:TrainingBaseline
):Promise<GeneratorResult>{

    const supabase=await createClient();

    const {
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        throw new Error(
            "Authentication is required."
        );
    }


    // Retrieve the athlete's saved preferences

    const [
        profileResult,
        goalResult,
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

    ]);


    if(profileResult.error){
        throw new Error(
            `Unable to retrieve athlete settings: ${
                profileResult.error.message
            }`
        );
    }

    if(goalResult.error){
        throw new Error(
            `Unable to retrieve race goal: ${
                goalResult.error.message
            }`
        );
    }


    // Generate the draft without writing
    // any database records.

    return generateTrainingDraft(
        baseline,
        profileResult.data,
        goalResult.data
    );
}