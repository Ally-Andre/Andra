import{ createClient } from "@/lib/supabase/server";

import{
    buildTrainingBaseline,
    getHistoryWindow,
} from "./baseline";

import type{
    TrainingBaseline,
} from "./baseline";

import{
    buildPerformanceHistory,
    getPerformanceWindow,
} from "./performance";

import type{
    PerformanceActivity,
    PerformanceHistory,
} from "./performance";


// Retrieve authenticated running history

async function getRunningHistory(
    start:string,
    end:string
):Promise<PerformanceActivity[]>{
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

    const activities:PerformanceActivity[]=[];

    const pageSize=500;

    let offset=0;


    // Retrieve running history in batches

    while(true){
        const {data,error}=await supabase
            .from("activities")
            .select(`
                id,
                name,
                started_at,
                distance_m,
                timer_time_seconds,
                elapsed_time_seconds
            `)
            .eq("user_id",user.id)
            .eq("sport","running")
            .gte("started_at",start)
            .lte("started_at",end)
            .order("started_at",{
                ascending:true,
            })
            .order("id",{
                ascending:true,
            })
            .range(
                offset,
                offset+pageSize-1
            );

        if(error){
            throw new Error(
                `Unable to retrieve running history: ${error.message}`
            );
        }

        if(!data||data.length===0){
            break;
        }

        activities.push(...data);

        if(data.length<pageSize){
            break;
        }

        offset+=pageSize;
    }

    return activities;
}


// Retrieve recent training baseline

export async function getTrainingBaseline(
    now:Date=new Date()
):Promise<TrainingBaseline>{
    const window=getHistoryWindow(now);

    const activities=await getRunningHistory(
        window.start,
        window.end
    );

    return buildTrainingBaseline(
        activities,
        now
    );
}


// Retrieve historical performance

export async function getAthletePerformanceHistory(
    now:Date=new Date()
):Promise<PerformanceHistory>{
    const window=getPerformanceWindow(
        26,
        now
    );

    const activities=await getRunningHistory(
        window.start,
        window.end
    );

    return buildPerformanceHistory(
        activities,
        now
    );
}