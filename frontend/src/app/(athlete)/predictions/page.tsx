import{ redirect } from "next/navigation";

import{ createClient } from "@/lib/supabase/server";

import{
    getAutomaticPerformance,
} from "@/lib/training/automatic-history";

import PredictionsClient from "./PredictionsClient";

export const dynamic="force-dynamic";


export default async function PredictionsPage(){
    const supabase=await createClient();

    const {
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        redirect("/auth/login");
    }

    const now=new Date();

    const [estimate,goalResult]=await Promise.all([
        getAutomaticPerformance(
            supabase,
            user.id,
            now
        ),

        supabase
            .from("race_goals")
            .select(`
                id,
                race_name,
                distance_m,
                race_date,
                target_time_seconds
            `)
            .eq("user_id",user.id)
            .eq("is_primary",true)
            .maybeSingle(),
    ]);

    if(goalResult.error){
        throw new Error(
            `Unable to retrieve race goal: ${goalResult.error.message}`
        );
    }

    return (
        <PredictionsClient
            estimate={estimate}
            goal={goalResult.data}
        />
    );
}