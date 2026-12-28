"use server";

import{ revalidatePath } from "next/cache";

import{ createClient } from "@/lib/supabase/server";


export interface WorkoutMatchActionState{
    status:"idle"|"success"|"error";
    message:string;
}


function validUuid(value:unknown):value is string{

    return(
        typeof value==="string" &&

        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            value
        )
    );
}


export async function updateWorkoutMatch(
    previousState:WorkoutMatchActionState,
    formData:FormData
):Promise<WorkoutMatchActionState>{

    void previousState;

    const workoutId=formData.get("workoutId");

    const activityId=formData.get("activityId");

    const operation=formData.get("operation");


    // Validate submitted identifiers.

    if(
        !validUuid(workoutId) ||
        !validUuid(activityId)
    ){

        return{
            status:"error",
            message:"Invalid workout or activity.",
        };

    }


    // Validate the requested operation.

    if(
        operation!=="confirm" &&
        operation!=="undo"
    ){

        return{
            status:"error",
            message:"Invalid workout action.",
        };

    }


    try{

        const supabase=await createClient();

        const{
            data:{user},
            error:authError,
        }=await supabase.auth.getUser();


        if(authError||!user){

            return{
                status:"error",
                message:"Please sign in again.",
            };

        }


        const functionName=

            operation==="confirm"

                ?"confirm_workout_match"

                :"undo_workout_match";


        const {data,error}=await supabase.rpc(
            functionName,
            {
                p_workout_id:workoutId,
                p_activity_id:activityId,
            }
        );


        if(error){

            console.error(
                "Workout match action failed:",
                error
            );

            revalidatePath("/training");

            return{
                status:"error",

                message:

                    operation==="confirm"

                        ?"Unable to confirm this match. "+
                        "The workout or activity may have changed."

                        :"Unable to undo this match. "+
                        "Please refresh and try again.",

            };

        }


        const result=data?.[0];


        const acceptedStatuses=

            operation==="confirm"

                ?["confirmed","already_confirmed"]

                :["unmatched","already_unmatched"];


        if(
            !result ||
            !acceptedStatuses.includes(result.status)
        ){

            return{
                status:"error",
                message:"Unexpected workout matching response.",
            };

        }


        // Refresh pages that depend on workout completion.

        revalidatePath("/training");

        revalidatePath("/dashboard");


        return{

            status:"success",

            message:

                operation==="confirm"

                    ?"Workout completion confirmed."

                    :"Workout match removed.",

        };


    }catch(error){

        console.error(
            "Unable to update workout match:",
            error
        );

        return{
            status:"error",
            message:"Something went wrong. Please try again.",
        };

    }
}