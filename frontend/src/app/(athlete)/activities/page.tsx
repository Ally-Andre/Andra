import{ redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import ActivitiesClient from "./ActivitiesClient";
import styles from "./activities.module.css";


// Calculate the start of the current week

function getWeekStart(){
    // South African local time (UTC+2)

    const offset=2*60*60*1000;

    const localDate=new Date(Date.now()+offset);

    const day=localDate.getUTCDay();

    const daysSinceMonday=(day+6)%7;

    localDate.setUTCDate(
        localDate.getUTCDate()-daysSinceMonday
    );

    localDate.setUTCHours(0,0,0,0);

    return new Date(
        localDate.getTime()-offset
    ).toISOString();
}


// Activities page

export default async function Activities(){
    const supabase=await createClient();


    // Verify authenticated athlete

    const {
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError || !user){
        redirect("/auth/login");
    }


    // Retrieve activity history and weekly statistics

    const weekStart=getWeekStart();

    const [
        historyResult,
        weeklyResult,
    ]=await Promise.all([

        supabase
            .from("activities")
            .select(`
                id,
                name,
                source,
                sport,
                started_at,
                distance_m,
                timer_time_seconds,
                average_speed_mps
            `)
            .eq("user_id",user.id)
            .eq("sport","running")
            .order("started_at",{
                ascending:false,
            })
            .limit(100),

        supabase
            .from("activities")
            .select(`
                distance_m,
                timer_time_seconds
            `)
            .eq("user_id",user.id)
            .eq("sport","running")
            .gte("started_at",weekStart)
            .lte("started_at",new Date().toISOString()),

    ]);


    // Handle database errors

    if(historyResult.error || weeklyResult.error){
        console.error(
            "Activity retrieval failed:",
            historyResult.error?.message??
            weeklyResult.error?.message
        );

        return (
            <div className={styles.activities}>
                <header className={styles.header}>
                    <h1>Every step counts.</h1>
                    <p>Unable to load your activities.</p>
                </header>

                <p className={styles.empty}>
                    Something went wrong while retrieving your
                    running history. Please try refreshing the page.
                </p>
            </div>
        );
    }


    // Calculate actual weekly statistics

    const weeklyActivities=weeklyResult.data??[];

    const weeklyDistance=weeklyActivities.reduce(
        (total,activity)=>total+(activity.distance_m??0),
        0
    )/1000;

    const weeklyDuration=weeklyActivities.reduce(
        (total,activity)=>total+(activity.timer_time_seconds??0),
        0
    );


    // Render interactive activity history

    return (
        <ActivitiesClient
            activities={historyResult.data??[]}
            weeklyDistance={weeklyDistance}
            weeklyDuration={weeklyDuration}
            weeklyRuns={weeklyActivities.length}
        />
    );
}