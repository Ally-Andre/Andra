"use server";

import{ revalidatePath } from "next/cache";

import{ createClient } from "@/lib/supabase/server";


export interface FinalisationActionState{
    status:"idle"|"success"|"error";
    message:string;
}


const uuidPattern=
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


function readIds(
    formData:FormData,
    name:string
):string[]|null{

    const values=formData.getAll(name);

    const ids:string[]=[];

    for(const value of values){

        if(
            typeof value!=="string" ||
            !uuidPattern.test(value)
        ){

            return null;

        }

        ids.push(value.toLowerCase());

    }


    if(new Set(ids).size!==ids.length){

        return null;

    }

    return ids;
}


export async function finaliseTrainingWeek(
    previousState:FinalisationActionState,
    formData:FormData
):Promise<FinalisationActionState>{

    void previousState;


    const planId=formData.get("planId");


    if(
        typeof planId!=="string" ||
        !uuidPattern.test(planId)
    ){

        return{
            status:"error",
            message:"Invalid training plan.",
        };

    }


    const skippedWorkoutIds=readIds(
        formData,
        "skippedWorkoutIds"
    );

    const acknowledgedActivityIds=readIds(
        formData,
        "acknowledgedActivityIds"
    );


    if(
        skippedWorkoutIds===null ||
        acknowledgedActivityIds===null
    ){

        return{
            status:"error",
            message:"Invalid workout review.",
        };

    }


    if(formData.get("confirmFinalisation")!=="yes"){

        return{
            status:"error",
            message:"Please confirm that you have reviewed this training week.",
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


        // The database validates ownership, workout
        // status, dates and all outstanding evidence.

        const{data,error}=await supabase.rpc(
            "finalise_training_week",
            {
                p_plan_id:planId,

                p_skipped_workout_ids:
                    skippedWorkoutIds,

                p_acknowledged_activity_ids:
                    acknowledgedActivityIds,
            }
        );


        if(error){

            console.error(
                "Training week finalisation failed:",
                error
            );


            if(error.code==="22023"){

                return{
                    status:"error",

                    message:
                        "Your review is incomplete or your activities have changed. Refresh this page and review the outstanding items again.",
                };

            }


            if(error.code==="55000"){

                return{
                    status:"error",

                    message:
                        "This training week is not ready to be finalised. Check the training dates and workout associations.",
                };

            }


            if(error.code==="42501"){

                return{
                    status:"error",

                    message:
                        "This training plan is unavailable.",
                };

            }


            return{
                status:"error",

                message:
                    "Unable to finalise your training week. Please try again.",
            };

        }


        const result=data?.[0];


        if(
            !result ||
            result.plan_id!==planId.toLowerCase() ||
            ![
                "finalised",
                "already_completed",
            ].includes(result.status)
        ){

            return{
                status:"error",

                message:
                    "Unexpected training finalisation response.",
            };

        }


        // Refresh the affected athlete pages.

        revalidatePath("/training");

        revalidatePath("/training/history");

        revalidatePath("/dashboard");

        revalidatePath("/");


        return{
            status:"success",

            message:
                result.status==="already_completed"

                    ?"This training week has already been finalised."

                    :"Your training week has been completed.",
        };

    }catch(error){

        console.error(
            "Unable to finalise training week:",
            error
        );


        return{
            status:"error",

            message:
                "Something went wrong. Please try again.",
        };

    }
}