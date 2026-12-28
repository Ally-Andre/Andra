import{ createClient } from "@/lib/supabase/server";

import type{
    SavedTrainingPlan,
} from "./saved-plans";


export interface HistoricalTrainingPlan{
    id:string;
    name:string;
    race_goal_id:string|null;
    start_date:string;
    end_date:string;
    status:string;
}


export interface HistoricalPlanList{
    plans:HistoricalTrainingPlan[];
    page:number;
    hasMore:boolean;
}


function calendarDate(date:Date){

    if(!Number.isFinite(date.getTime())){

        throw new Error(
            "Invalid training history date."
        );

    }

    return new Date(

        date.getTime()+2*60*60*1000

    ).toISOString().slice(0,10);
}


function validUuid(value:string){

    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value
    );
}


// Retrieve previous approved training plans.

export async function getHistoricalTrainingPlans(
    page:number=1,
    now:Date=new Date()
):Promise<HistoricalPlanList>{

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


    const today=calendarDate(now);

    const pageSize=12;

    const currentPage=

        Number.isSafeInteger(page)&&page>0

            ?page

            :1;


    const offset=(currentPage-1)*pageSize;


    // Retrieve one additional record to determine
    // whether another page exists.

    const {data,error}=await supabase

        .from("training_plans")

        .select(`
            id,
            name,
            race_goal_id,
            start_date,
            end_date,
            status
        `)

        .eq("user_id",user.id)

        .in("status",[
            "active",
            "completed",
        ])

        .lt("end_date",today)

        .order("end_date",{ascending:false})

        .order("id",{ascending:false})

        .range(
            offset,
            offset+pageSize
        );


    if(error){

        throw new Error(
            `Unable to retrieve training history: ${error.message}`
        );

    }


    const plans=data??[];


    return{

        plans:plans.slice(0,pageSize),

        page:currentPage,

        hasMore:plans.length>pageSize,

    };
}


// Retrieve a specific historical training plan.

export async function getHistoricalTrainingPlan(
    planId:string,
    now:Date=new Date()
):Promise<SavedTrainingPlan|null>{

    if(!validUuid(planId)){

        return null;

    }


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


    const today=calendarDate(now);


    // Retrieve only plans owned by the current athlete
    // whose scheduled training period has ended.

    const{
        data:plan,
        error:planError,
    }=await supabase

        .from("training_plans")

        .select(`
            id,
            name,
            race_goal_id,
            start_date,
            end_date,
            status
        `)

        .eq("id",planId)

        .eq("user_id",user.id)

        .in("status",[
            "active",
            "completed",
        ])

        .lt("end_date",today)

        .maybeSingle();


    if(planError){

        throw new Error(
            `Unable to retrieve historical plan: ${planError.message}`
        );

    }


    if(!plan){

        return null;

    }


    // Retrieve the workouts belonging to the plan.

    const{
        data:workouts,
        error:workoutError,
    }=await supabase

        .from("planned_workouts")

        .select(`
            id,
            scheduled_date,
            week_number,
            workout_type,
            title,
            description,
            planned_distance_m,
            planned_duration_seconds,
            status
        `)

        .eq("user_id",user.id)

        .eq("training_plan_id",plan.id)

        .order("scheduled_date",{ascending:true})

        .order("id",{ascending:true});


    if(workoutError){

        throw new Error(
            `Unable to retrieve historical workouts: ${workoutError.message}`
        );

    }


    if(!workouts||workouts.length===0){

        throw new Error(
            "The historical plan contains no workouts."
        );

    }


    return{

        ...plan,

        workouts,

    };
}