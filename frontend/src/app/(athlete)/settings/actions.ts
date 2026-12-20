"use server";

import{ revalidatePath } from "next/cache";
import{ createClient } from "@/lib/supabase/server";
import{
    days,
    dayNumbers,
    raceDistances,
    raceDistanceMetres,
    timeToSeconds,
    validRaceDate,
} from "@/lib/athlete";
import type{ AthleteProfile } from "@/lib/athlete";

interface SaveResult{
    success:boolean;
    message:string;
}


// Validate athlete preferences

function validateProfile(profile:AthleteProfile):string|null{
    if(
        !profile||
        typeof profile.name!=="string"||
        typeof profile.experience!=="string"||
        typeof profile.weeklyDistance!=="string"||
        typeof profile.raceName!=="string"||
        typeof profile.raceDate!=="string"||
        typeof profile.goalTime!=="string"||
        typeof profile.reviewChanges!=="boolean"
    ){
        return "Invalid athlete preferences.";
    }

    if(profile.name.trim().length>60){
        return "Your name cannot exceed 60 characters.";
    }

    if(
        ![
            "",
            "beginner",
            "intermediate",
            "experienced",
        ].includes(profile.experience)
    ){
        return "Select a valid running experience.";
    }

    if(profile.weeklyDistance!==""){
        const distance=Number(profile.weeklyDistance);

        if(
            !Number.isFinite(distance)||
            distance<0||
            Math.round(distance*1000)>2147483647
        ){
            return "Enter a valid weekly running distance.";
        }
    }

    if(
        !Array.isArray(profile.runningDays)||
        profile.runningDays.length===0||
        profile.runningDays.length>7||
        profile.runningDays.some(day=>!days.includes(day))||
        new Set(profile.runningDays).size!==profile.runningDays.length
    ){
        return "Select valid preferred running days.";
    }

    if(
        profile.longRunDay!==""&&
        !profile.runningDays.includes(profile.longRunDay)
    ){
        return "Your long-run day must be a preferred running day.";
    }

    if(!raceDistances.includes(profile.raceDistance)){
        return "Select a valid race distance.";
    }

    if(profile.raceName.trim().length>100){
        return "Your race name cannot exceed 100 characters.";
    }

    if(profile.raceDate&&!validRaceDate(profile.raceDate)){
        return "Enter a valid race date.";
    }

    if(
        profile.goalTime&&
        timeToSeconds(profile.goalTime)===null
    ){
        return "Enter a valid race time, such as 1:45:00.";
    }

    if(
        (profile.raceDate||profile.goalTime)&&
        !profile.raceName.trim()
    ){
        return "Enter a name for your race goal.";
    }

    return null;
}


// Save athlete settings

export async function saveAthleteSettings(
    profile:AthleteProfile
):Promise<SaveResult>{
    const validationError=validateProfile(profile);

    if(validationError){
        return {
            success:false,
            message:validationError,
        };
    }

    let profileSaved=false;

    try{
        const supabase=await createClient();

        const{
            data:{user},
            error:authError,
        }=await supabase.auth.getUser();

        if(authError||!user){
            return {
                success:false,
                message:"Please log in again to save your preferences.",
            };
        }


        // Find the athlete's existing primary race

        const{
            data:existingRace,
            error:raceLookupError,
        }=await supabase
            .from("race_goals")
            .select("id")
            .eq("user_id",user.id)
            .eq("is_primary",true)
            .maybeSingle();

        if(raceLookupError){
            throw new Error(raceLookupError.message);
        }

        const raceName=profile.raceName.trim();

        if(existingRace&&!raceName){
            return {
                success:false,
                message:"Enter a name for your existing race goal.",
            };
        }


        // Save athlete profile

        const {error:profileError}=await supabase
            .from("athlete_profiles")
            .upsert(
                {
                    user_id:user.id,

                    display_name:profile.name.trim(),

                    experience:profile.experience||null,

                    weekly_distance_m:
                        profile.weeklyDistance===""
                            ?null
                            :Math.round(
                                Number(profile.weeklyDistance)*1000
                            ),

                    running_days:days
                        .filter(
                            day=>profile.runningDays.includes(day)
                        )
                        .map(day=>dayNumbers[day]),

                    long_run_day:
                        profile.longRunDay
                            ?dayNumbers[profile.longRunDay]
                            :null,

                    review_changes:profile.reviewChanges,
                },
                {
                    onConflict:"user_id",
                }
            );

        if(profileError){
            throw new Error(profileError.message);
        }

        profileSaved=true;


        // Create or update the primary race goal

        if(raceName){
            const raceGoal={
                user_id:user.id,
                race_name:raceName,

                distance_m:
                    raceDistanceMetres[profile.raceDistance],

                race_date:profile.raceDate||null,

                target_time_seconds:
                    profile.goalTime
                        ?timeToSeconds(profile.goalTime)
                        :null,

                is_primary:true,
            };

            if(existingRace){
                const {error}=await supabase
                    .from("race_goals")
                    .update(raceGoal)
                    .eq("id",existingRace.id)
                    .eq("user_id",user.id)
                    .eq("is_primary",true)
                    .select("id")
                    .single();

                if(error){
                    throw new Error(error.message);
                }
            }
            else{
                const {error}=await supabase
                    .from("race_goals")
                    .insert(raceGoal);

                if(error){
                    throw new Error(error.message);
                }
            }
        }


        // Refresh affected pages

        revalidatePath("/settings");

        revalidatePath("/dashboard");

        revalidatePath("/training");

        revalidatePath("/predictions");

        return {
            success:true,
            message:"Your settings have been saved.",
        };

    }catch(error){
        console.error(
            "Unable to save athlete settings:",
            error
        );

        return {
            success:false,
            message:profileSaved
                ?"Your profile was saved, but the remaining settings could not be confirmed. Please try again."
                :"Unable to save your settings. Please try again.",
        };
    }
}