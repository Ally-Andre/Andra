export const dynamic="force-dynamic";

import Link from "next/link";
import{ createClient } from "@/lib/supabase/server";
import type{ Database } from "@/types/database";
import ProgressClient from "./ProgressClient";
import styles from "./progress.module.css";

type Activity=Pick<
    Database["public"]["Tables"]["activities"]["Row"],
    | "id"
    | "name"
    | "started_at"
    | "distance_m"
    | "timer_time_seconds"
    | "average_heart_rate_bpm"
    | "average_cadence_spm"
>;

type ProgressResult=
    | {
        status:"success";
        activities:Activity[];
    }
    | {
        status:"unauthenticated";
    }
    | {
        status:"error";
    };


// Retrieve athlete running history

async function getProgressData(
    now:string
):Promise<ProgressResult>{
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

        const activities:Activity[]=[];

        const pageSize=500;

        let offset=0;


        // Retrieve activity history in batches

        while(true){
            const {data,error}=await supabase
                .from("activities")
                .select(`
                    id,
                    name,
                    started_at,
                    distance_m,
                    timer_time_seconds,
                    average_heart_rate_bpm,
                    average_cadence_spm
                `)
                .eq("user_id",user.id)
                .eq("sport","running")
                .lte("started_at",now)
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
                throw new Error(error.message);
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

        return {
            status:"success",
            activities,
        };

    }catch(error){
        console.error(
            "Unable to retrieve progress data:",
            error
        );

        return {
            status:"error",
        };
    }
}


// Render progress page

export default async function Progress(){
    const now=new Date().toISOString();

    const result=await getProgressData(now);


    // Unauthenticated athlete

    if(result.status==="unauthenticated"){
        return (
            <div className={styles.progress}>

                <header className={styles.header}>
                    <h1>Look how far you&apos;ve come.</h1>

                    <p>
                        Log in to view your running progress.
                    </p>
                </header>

                <Link
                    href="/auth/login"
                    className={styles.relatedLink}
                >
                    Log in
                    <strong className={styles.arrow}>
                        →
                    </strong>
                </Link>

            </div>
        );
    }


    // Database retrieval error

    if(result.status==="error"){
        return (
            <div className={styles.progress}>

                <header className={styles.header}>
                    <h1>Look how far you&apos;ve come.</h1>

                    <p>
                        Unable to load your progress.
                        Please refresh and try again.
                    </p>
                </header>

            </div>
        );
    }


    // Render actual athlete progress

    return (
        <ProgressClient
            activities={result.activities}
            now={now}
        />
    );
}