"use server";
import{ redirect } from "next/navigation";
import{ revalidatePath } from "next/cache";
import{ createClient } from "@/lib/supabase/server";
import{
    getRescheduleProposal,
} from "@/lib/training/reschedule-history";

export async function confirmReschedule(
    formData:FormData
){
    const supabase=await createClient();

    const{
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError||!user){
        redirect("/auth/login");
    }

    const planId=formData.get("planId");
    const workoutId=formData.get("workoutId");
    const restDayId=formData.get("restDayId");
    const originalDate=formData.get("originalDate");
    const newDate=formData.get("newDate");
    const acknowledged=
        formData.get("acknowledged");

    if(
        typeof planId!=="string"||
        typeof workoutId!=="string"||
        typeof restDayId!=="string"||
        typeof originalDate!=="string"||
        typeof newDate!=="string"||
        acknowledged!=="yes"
    ){
        redirect(
            "/training/reschedule?result=invalid"
        );
    }

    let outcome="changed";

    try{
        // Recalculate using current database evidence.
        const proposal=await getRescheduleProposal(
            new Date()
        );

        if(
            proposal.status==="available"&&
            proposal.planId===planId&&
            proposal.workout.id===workoutId&&
            proposal.restDay.id===restDayId&&
            proposal.workout.scheduled_date===originalDate&&
            proposal.restDay.scheduled_date===newDate
        ){
            const{data,error}=await supabase.rpc(
                "reschedule_training_workout",
                {
                    p_plan_id:planId,
                    p_workout_id:workoutId,
                    p_rest_day_id:restDayId,
                    p_original_date:originalDate,
                    p_new_date:newDate,
                }
            );

            if(error){
                console.error(
                    "Unable to reschedule workout:",
                    error.message
                );
                outcome="error";
            }else if(
                data?.[0]?.status==="rescheduled"
            ){
                outcome="success";
            }else{
                outcome="error";
            }
        }
    }catch(error){
        console.error(
            "Unable to validate workout reschedule:",
            error
        );
        outcome="error";
    }

    if(outcome==="success"){
        revalidatePath("/training");
        revalidatePath("/training/history");
        revalidatePath("/training/programme");
        revalidatePath("/training/guide");
        revalidatePath("/training/reschedule");
        revalidatePath("/andre");
    }

    redirect(
        `/training/reschedule?result=${outcome}`
    );
}