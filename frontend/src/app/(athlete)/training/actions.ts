"use server";

import{ revalidatePath } from "next/cache";

import{
    getTrainingBaseline,
} from "@/lib/training/history";

import{
    getTrainingDraft,
} from "@/lib/training/draft-history";

import{
    draftSignature,
    persistTrainingDraft,
} from "@/lib/training/saved-plans";


export interface SaveDraftState{
    status:"idle"|"success"|"error";
    message:string;
}


export async function saveTrainingDraft(
    previousState:SaveDraftState,
    formData:FormData
):Promise<SaveDraftState>{

    const reviewedSignature=formData.get(
        "signature"
    );

    if(
        typeof reviewedSignature!=="string" ||
        reviewedSignature.length===0 ||
        reviewedSignature.length>10000
    ){
        return{
            status:"error",
            message:"The reviewed training draft is invalid.",
        };
    }

    try{

        // Recalculate using current authenticated data.

        const now=new Date();

        const baseline=await getTrainingBaseline(now);

        const result=await getTrainingDraft(baseline);

        if(result.status!=="available"){
            return{
                status:"error",
                message:result.reason,
            };
        }


        // Ensure the reviewed schedule has not changed.

        const currentSignature=draftSignature(
            result.plan
        );

        if(currentSignature!==reviewedSignature){

            revalidatePath("/training");

            return{
                status:"error",
                message:
                    "Your training data or settings have changed. Review the updated draft before saving.",
            };
        }


        // Persist the validated schedule.

        const saved=await persistTrainingDraft(
            result.plan
        );

        revalidatePath("/training");

        return{
            status:"success",

            message:saved.status==="saved"
                ?"Your training draft has been saved."
                :"A saved plan already exists for these dates.",
        };

    }
    catch(error){

        console.error(
            "Training draft save failed:",
            error
        );

        return{
            status:"error",
            message:
                "Unable to save your training draft. Please try again.",
        };
    }
}