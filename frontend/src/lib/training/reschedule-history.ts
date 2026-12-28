import{ createClient } from "@/lib/supabase/server";
import{
    getSavedTrainingPlan,
} from "./saved-plans";
import{
    getTrainingWeekData,
} from "./matching-history";
import{
    suggestWorkoutReschedule,
} from "./rescheduling";
import type{
    RescheduleResult,
} from "./rescheduling";

export async function getRescheduleProposal(
    now:Date=new Date()
):Promise<RescheduleResult>{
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

    const plan=await getSavedTrainingPlan(now);

    if(!plan||plan.status!=="active"){
        return{
            status:"unavailable",
            reason:
                "An approved active training plan is required.",
        };
    }

    const[
        profileResult,
        data,
    ]=await Promise.all([
        supabase
            .from("athlete_profiles")
            .select("running_days")
            .eq("user_id",user.id)
            .maybeSingle(),
        getTrainingWeekData(
            plan,
            now
        ),
    ]);

    if(profileResult.error){
        throw new Error(
            "Unable to retrieve preferred running days."
        );
    }

    return suggestWorkoutReschedule(
        plan,
        data.activities,
        data.confirmedMatches,
        profileResult.data?.running_days??[],
        now
    );
}