import{ notFound,redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import type{ Database } from "@/types/database";
import ActivityClient from "./ActivityClient";

type Sample=Pick<
    Database["public"]["Tables"]["activity_samples"]["Row"],
    | "sample_index"
    | "elapsed_milliseconds"
    | "distance_m"
    | "speed_mps"
    | "heart_rate_bpm"
    | "cadence_spm"
    | "altitude_m"
    | "power_w"
    | "latitude"
    | "longitude"
>;

interface ActivityPageProps{
    params:Promise<{
        id:string;
    }>;
}


// Retrieve all activity samples

async function getActivitySamples(
    supabase:Awaited<ReturnType<typeof createClient>>,
    activityId:string,
    userId:string
){
    const samples:Sample[]=[];

    const pageSize=500;

    let offset=0;

    while(true){
        const {data,error}=await supabase
            .from("activity_samples")
            .select(`
                sample_index,
                elapsed_milliseconds,
                distance_m,
                speed_mps,
                heart_rate_bpm,
                cadence_spm,
                altitude_m,
                power_w,
                latitude,
                longitude
            `)
            .eq("activity_id",activityId)
            .eq("user_id",userId)
            .order("sample_index",{
                ascending:true,
            })
            .range(
                offset,
                offset+pageSize-1
            );

        if(error){
            throw new Error(
                "Unable to retrieve activity measurements."
            );
        }

        if(!data || data.length===0){
            break;
        }

        samples.push(...data);

        offset+=data.length;

        if(data.length<pageSize){
            break;
        }
    }

    return samples;
}


// Activity detail page

export default async function ActivityPage({
    params,
}:ActivityPageProps){

    const {id}=await params;

    const supabase=await createClient();


    // Verify athlete authentication

    const {
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError || !user){
        redirect("/auth/login");
    }


    // Validate activity ID

    const uuidPattern=
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if(!uuidPattern.test(id)){
        notFound();
    }


    // Retrieve activity summary

    const {
        data:activity,
        error:activityError,
    }=await supabase
        .from("activities")
        .select(`
            id,
            name,
            source,
            started_at,
            distance_m,
            timer_time_seconds,
            elapsed_time_seconds,
            moving_time_seconds,
            average_speed_mps,
            max_speed_mps,
            average_heart_rate_bpm,
            max_heart_rate_bpm,
            average_cadence_spm,
            max_cadence_spm,
            elevation_gain_m,
            elevation_loss_m,
            calories,
            average_power_w
        `)
        .eq("id",id)
        .eq("user_id",user.id)
        .maybeSingle();

    if(activityError){
        throw new Error(
            "Unable to retrieve activity."
        );
    }

    if(!activity){
        notFound();
    }


    // Retrieve complete lap and sensor data

    const [
        lapsResult,
        samples,
    ]=await Promise.all([

        supabase
            .from("activity_laps")
            .select(`
                lap_number,
                distance_m,
                timer_time_seconds,
                average_speed_mps,
                average_heart_rate_bpm,
                average_cadence_spm
            `)
            .eq("activity_id",id)
            .eq("user_id",user.id)
            .order("lap_number",{
                ascending:true,
            }),

        getActivitySamples(
            supabase,
            id,
            user.id
        ),

    ]);

    if(lapsResult.error){
        throw new Error(
            "Unable to retrieve activity laps."
        );
    }


    // Render activity

    return (
        <ActivityClient
            activity={activity}
            laps={lapsResult.data??[]}
            samples={samples}
        />
    );
}