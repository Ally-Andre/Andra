export interface MatchingWorkout{
    id:string;
    scheduled_date:string;
    workout_type:string;
    title:string;
    planned_distance_m:number|null;
    planned_duration_seconds?:number|null;
    status:string;
}

export interface MatchingPlan{
    id:string;
    start_date:string;
    end_date:string;
    status:string;
    workouts:MatchingWorkout[];
}

export interface MatchingActivity{
    id:string;
    name:string;
    sport:string;
    started_at:string;
    distance_m:number|null;

    timer_time_seconds?:number|null;
    moving_time_seconds?:number|null;
    elapsed_time_seconds?:number|null;

    average_heart_rate_bpm?:number|null;
    max_heart_rate_bpm?:number|null;

    source_metadata?:unknown;
}

export type MatchStatus=
    |"candidate"
    |"confirmed"
    |"review"
    |"awaiting_run"
    |"no_recorded_run"
    |"upcoming"
    |"rest"
    |"closed";

export type DistanceClassification=
    |"below_target"
    |"on_target"
    |"above_target";

export interface DistanceAssessment{
    plannedDistanceM:number;
    actualDistanceM:number;
    differenceM:number;
    adherencePercent:number;
    classification:DistanceClassification;
}

export interface WorkoutMatch{
    workout:MatchingWorkout;
    status:MatchStatus;
    activity:MatchingActivity|null;
    candidates:MatchingActivity[];
    distance:DistanceAssessment|null;

    confirmedActivityId?:string;
    confirmedMatchId?:string;
}

export interface UnplannedActivity{
    activity:MatchingActivity;
    date:string;
    reason:"rest_day"|"no_workout";
}

export interface MatchingResult{
    planId:string;
    asOf:string;
    workouts:WorkoutMatch[];
    unplannedActivities:UnplannedActivity[];
}


// South African calendar dates.

function calendarDate(date:Date):string{

    if(!Number.isFinite(date.getTime())){
        throw new Error("Invalid date.");
    }

    return new Date(
        date.getTime()+2*60*60*1000
    ).toISOString().slice(0,10);
}


function validCalendarDate(value:string):boolean{

    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)){
        return false;
    }

    const date=new Date(
        `${value}T00:00:00Z`
    );

    return(
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0,10)===value
    );
}


function positiveNumber(
    value:number|null
):value is number{

    return(
        typeof value==="number" &&
        Number.isFinite(value) &&
        value>0
    );
}


// Evaluate distance independently of intensity.

export function assessWorkoutDistance(
    plannedDistanceM:number|null,
    actualDistanceM:number|null
):DistanceAssessment|null{

    if(
        !positiveNumber(plannedDistanceM) ||
        !positiveNumber(actualDistanceM)
    ){
        return null;
    }

    const differenceM=
        actualDistanceM-plannedDistanceM;

    const adherencePercent=
        actualDistanceM/plannedDistanceM*100;

    const toleranceM=plannedDistanceM*0.1;

    let classification:DistanceClassification=
        "on_target";

    if(differenceM< -toleranceM){
        classification="below_target";
    }

    if(differenceM>toleranceM){
        classification="above_target";
    }

    return{
        plannedDistanceM,
        actualDistanceM,
        differenceM,
        adherencePercent,
        classification,
    };
}


// Match recorded runs against an approved plan.

export function matchTrainingWorkouts(
    plan:MatchingPlan,
    activities:MatchingActivity[],
    now:Date=new Date()
):MatchingResult{

    if(plan.status!=="active"){
        throw new Error(
            "Only active training plans can be matched."
        );
    }

    if(
        !validCalendarDate(plan.start_date) ||
        !validCalendarDate(plan.end_date) ||
        plan.end_date<plan.start_date
    ){
        throw new Error(
            "Invalid training plan dates."
        );
    }

    const today=calendarDate(now);

    const workoutsByDate=
        new Map<string,MatchingWorkout[]>();

    const workoutIds=new Set<string>();


    // Group scheduled workouts by date.

    for(const workout of plan.workouts){

        if(workoutIds.has(workout.id)){
            throw new Error(
                "Duplicate planned workout ID."
            );
        }

        workoutIds.add(workout.id);

        if(
            !validCalendarDate(workout.scheduled_date) ||
            workout.scheduled_date<plan.start_date ||
            workout.scheduled_date>plan.end_date
        ){
            throw new Error(
                "Workout date is outside the training plan."
            );
        }

        const existing=
            workoutsByDate.get(workout.scheduled_date)??[];

        existing.push(workout);

        workoutsByDate.set(
            workout.scheduled_date,
            existing
        );
    }


    // Group valid activities by date.

    const activitiesByDate=
        new Map<string,MatchingActivity[]>();

    const seenActivities=
        new Map<string,MatchingActivity>();

    for(const activity of activities){

        if(
            !activity.id ||
            activity.sport!=="running"
        ){
            continue;
        }

        const startedAt=new Date(
            activity.started_at
        );

        if(
            !Number.isFinite(startedAt.getTime()) ||
            startedAt.getTime()>now.getTime()
        ){
            continue;
        }

        const date=calendarDate(startedAt);

        if(
            date<plan.start_date ||
            date>plan.end_date
        ){
            continue;
        }

        const existingActivity=
            seenActivities.get(activity.id);

        if(existingActivity){

            if(
                existingActivity.started_at!==activity.started_at ||
                existingActivity.distance_m!==activity.distance_m
            ){
                throw new Error(
                    "Conflicting duplicate activity."
                );
            }

            continue;
        }

        seenActivities.set(
            activity.id,
            activity
        );

        const existing=
            activitiesByDate.get(date)??[];

        existing.push(activity);

        activitiesByDate.set(
            date,
            existing
        );
    }


    // Identify candidate matches.

    const matches:WorkoutMatch[]=[];

    for(const workout of plan.workouts){

        const date=workout.scheduled_date;

        const candidates=[
            ...(activitiesByDate.get(date)??[]),
        ].sort(
            (first,second)=>
                first.started_at.localeCompare(
                    second.started_at
                ) ||
                first.id.localeCompare(second.id)
        );

        const dailyWorkouts=
            workoutsByDate.get(date)??[];

        const runningWorkouts=dailyWorkouts.filter(
            item=>item.workout_type!=="rest"
        );

        let status:MatchStatus;

        let activity:MatchingActivity|null=null;

        let distance:DistanceAssessment|null=null;

        if(workout.status!=="scheduled"){

            status="closed";

        }else if(workout.workout_type==="rest"){

            status="rest";

        }else if(date>today){

            status="upcoming";

        }else if(candidates.length===0){

            status=
                date===today
                    ?"awaiting_run"
                    :"no_recorded_run";

        }else if(
            candidates.length>1 ||
            runningWorkouts.length!==1
        ){

            status="review";

        }else{

            activity=candidates[0];

            status="candidate";

            distance=assessWorkoutDistance(
                workout.planned_distance_m,
                activity.distance_m
            );
        }

        matches.push({
            workout,
            status,
            activity,
            candidates,
            distance,
        });
    }


    // Identify runs without scheduled running workouts.

    const unplannedActivities:UnplannedActivity[]=[];

    for(const [date,dailyActivities] of activitiesByDate){

        const dailyWorkouts=
            workoutsByDate.get(date)??[];

        const hasRunningWorkout=dailyWorkouts.some(
            workout=>workout.workout_type!=="rest"
        );

        if(hasRunningWorkout){
            continue;
        }

        const hasRestDay=dailyWorkouts.some(
            workout=>workout.workout_type==="rest"
        );

        for(const activity of dailyActivities){

            unplannedActivities.push({
                activity,
                date,

                reason:
                    hasRestDay
                        ?"rest_day"
                        :"no_workout",
            });
        }
    }


    matches.sort(
        (first,second)=>
            first.workout.scheduled_date.localeCompare(
                second.workout.scheduled_date
            ) ||
            first.workout.id.localeCompare(
                second.workout.id
            )
    );

    unplannedActivities.sort(
        (first,second)=>
            first.date.localeCompare(second.date) ||
            first.activity.id.localeCompare(
                second.activity.id
            )
    );


    return{
        planId:plan.id,
        asOf:today,
        workouts:matches,
        unplannedActivities,
    };
}