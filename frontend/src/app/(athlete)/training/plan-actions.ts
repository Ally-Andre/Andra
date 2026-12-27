"use server";

import{ revalidatePath } from "next/cache";
import{ createClient } from "@/lib/supabase/server";

export interface PlanActionState{
    status:"idle"|"success"|"error";
    message:string;
}

export async function changeTrainingPlan(
    previousState:PlanActionState,
    formData:FormData
):Promise<PlanActionState>{

    void previousState;

    const planId=formData.get("planId");
    const operation=formData.get("operation");

    if(
        typeof planId!=="string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)
    ){
        return {
            status:"error",
            message:"Invalid training plan.",
        };
    }

    if(
        operation!=="activate" &&
        operation!=="archive"
    ){
        return {
            status:"error",
            message:"Invalid training plan action.",
        };
    }

    try{

        const supabase=await createClient();

        const {
            data:{user},
            error:authError,
        }=await supabase.auth.getUser();

        if(authError||!user){
            return {
                status:"error",
                message:"Please sign in again.",
            };
        }

        const functionName=
            operation==="activate"
                ?"activate_training_plan"
                :"archive_training_draft";

        const {data,error}=await supabase.rpc(
            functionName,
            {
                p_plan_id:planId,
            }
        );

        if(error){

            console.error(
                "Training plan action failed:",
                error
            );

            return {
                status:"error",
                message:
                    operation==="activate"
                        ?"Unable to activate your training plan."
                        :"Unable to discard your draft.",
            };
        }

        const result=data?.[0];

        const validStatuses=
            operation==="activate"
                ?["activated","already_active"]
                :["archived","already_archived"];

        if(
            !result ||
            result.plan_id!==planId ||
            !validStatuses.includes(result.status)
        ){
            return {
                status:"error",
                message:"Unexpected training plan response.",
            };
        }

        revalidatePath("/training");
        revalidatePath("/dashboard");

        return {
            status:"success",

            message:
                operation==="activate"
                    ?"Your training plan is now active."
                    :"Your draft has been discarded.",
        };

    }catch(error){

        console.error(
            "Unable to update training plan:",
            error
        );

        return {
            status:"error",
            message:"Something went wrong. Please try again.",
        };
    }
}