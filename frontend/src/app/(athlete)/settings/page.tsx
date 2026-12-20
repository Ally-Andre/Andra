export const dynamic="force-dynamic";

import Link from "next/link";
import{ createClient } from "@/lib/supabase/server";
import{
    days,
    dayNumbers,
    defaultProfile,
    getRaceDistance,
    formatRaceTime,
} from "@/lib/athlete";
import type{ AthleteProfile } from "@/lib/athlete";
import SettingsClient from "./SettingsClient";
import styles from "./settings.module.css";

type SettingsResult=
    | {
        status:"success";
        profile:AthleteProfile;
        garminActivityCount:number|null;
    }
    | {
        status:"unauthenticated";
    }
    | {
        status:"error";
    };


// Retrieve athlete settings

async function getSettings():Promise<SettingsResult>{
    try{
        const supabase=await createClient();

        const{
            data:{user},
            error:authError,
        }=await supabase.auth.getUser();

        if(authError||!user){
            return {
                status:"unauthenticated",
            };
        }


        // Retrieve profile, race goal and Garmin history

        const [
            profileResult,
            raceResult,
            garminResult,
        ]=await Promise.all([

            supabase
                .from("athlete_profiles")
                .select("*")
                .eq("user_id",user.id)
                .maybeSingle(),

            supabase
                .from("race_goals")
                .select("*")
                .eq("user_id",user.id)
                .eq("is_primary",true)
                .maybeSingle(),

            supabase
                .from("activities")
                .select("id",{
                    count:"exact",
                    head:true,
                })
                .eq("user_id",user.id)
                .eq("source","garmin"),

        ]);

        if(profileResult.error){
            throw new Error(profileResult.error.message);
        }

        if(raceResult.error){
            throw new Error(raceResult.error.message);
        }

        const savedProfile=profileResult.data;

        const savedRace=raceResult.data;


        // Initialise athlete preferences

        const profile:AthleteProfile={
            ...defaultProfile,
            runningDays:[...defaultProfile.runningDays],
        };


        // Convert database values into form values

        if(savedProfile){
            profile.name=savedProfile.display_name;

            profile.experience=savedProfile.experience??"";

            profile.weeklyDistance=
                savedProfile.weekly_distance_m===null
                    ?""
                    :String(
                        savedProfile.weekly_distance_m/1000
                    );

            profile.runningDays=days.filter(
                day=>savedProfile.running_days.includes(
                    dayNumbers[day]
                )
            );

            profile.longRunDay=days.find(
                day=>dayNumbers[day]===savedProfile.long_run_day
            )??"";

            profile.reviewChanges=savedProfile.review_changes;
        }


        // Restore the primary race goal

        if(savedRace){
            const raceDistance=getRaceDistance(
                savedRace.distance_m
            );

            if(!raceDistance){
                throw new Error(
                    "Unsupported saved race distance."
                );
            }

            profile.raceName=savedRace.race_name;

            profile.raceDistance=raceDistance;

            profile.raceDate=savedRace.race_date??"";

            profile.goalTime=formatRaceTime(
                savedRace.target_time_seconds
            );
        }

        return {
            status:"success",
            profile,

            garminActivityCount:
                garminResult.error
                    ?null
                    :garminResult.count,
        };

    }catch(error){
        console.error(
            "Unable to retrieve athlete settings:",
            error
        );

        return {
            status:"error",
        };
    }
}


// Render Settings

export default async function Settings(){
    const result=await getSettings();

    if(result.status==="unauthenticated"){
        return (
            <div className={styles.settings}>

                <header className={styles.header}>
                    <h1>Make it yours.</h1>

                    <p>
                        Log in to manage your athlete preferences.
                    </p>
                </header>

                <Link
                    href="/auth/login"
                    className={styles.saveButton}
                >
                    Log in
                </Link>

            </div>
        );
    }

    if(result.status==="error"){
        return (
            <div className={styles.settings}>

                <header className={styles.header}>
                    <h1>Make it yours.</h1>

                    <p>
                        Unable to load your athlete preferences.
                        Please refresh and try again.
                    </p>
                </header>

            </div>
        );
    }

    return (
        <SettingsClient
            initialProfile={result.profile}
            garminActivityCount={result.garminActivityCount}
        />
    );
}