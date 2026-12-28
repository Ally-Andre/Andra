import type{
    MatchingPlan,
    MatchingActivity,
} from "./matching";

import type{
    ConfirmedWorkoutMatch,
} from "./confirmed-matches";


export type WeeklyReviewStatus=
    |"upcoming"
    |"in_progress"
    |"closed";


export interface WorkoutReviewCounts{
    planned:number;
    confirmed:number;
    completedWithoutMatch:number;
    skipped:number;
    cancelled:number;
    upcoming:number;
    awaitingRun:number;
    noRecordedRun:number;
    needsReview:number;
}


export interface WeeklyTrainingReview{
    planId:string;

    startDate:string;
    endDate:string;
    asOf:string;

    status:WeeklyReviewStatus;

    workouts:WorkoutReviewCounts;

    plannedDistanceM:number;
    recordedDistanceM:number;
    confirmedDistanceM:number;
    unconfirmedDistanceM:number;

    distanceAdherencePercent:number|null;
    completionPercent:number|null;

    recordedRuns:number;
    runningDays:number;
    longestRunM:number;

    unconfirmedRuns:number;
    restDayRuns:number;

    missingDistanceRuns:number;
    missingPlannedDistances:number;
    missingConfirmedActivities:number;

    requiresReview:boolean;

    reviewReasons:string[];
}


// South African calendar dates.

function calendarDate(date:Date):string{

    if(!Number.isFinite(date.getTime())){
        throw new Error("Invalid review date.");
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


function validDistance(value:number|null):value is number{

    return(
        typeof value==="number" &&
        Number.isFinite(value) &&
        value>0
    );
}


// Review an approved or completed seven-day plan.

export function reviewTrainingWeek(
    plan:MatchingPlan,
    activities:MatchingActivity[],
    confirmedMatches:ConfirmedWorkoutMatch[],
    now:Date=new Date()
):WeeklyTrainingReview{


    // Validate the training plan.

    if(
        plan.status!=="active" &&
        plan.status!=="completed"
    ){

        throw new Error(
            "Only approved training plans can be reviewed."
        );

    }

    if(
        !validCalendarDate(plan.start_date) ||
        !validCalendarDate(plan.end_date)
    ){

        throw new Error(
            "Invalid training plan dates."
        );

    }

    const start=new Date(
        `${plan.start_date}T00:00:00Z`
    );

    const end=new Date(
        `${plan.end_date}T00:00:00Z`
    );

    const planDays=

        (end.getTime()-start.getTime())/

        (24*60*60*1000)+1;


    // This first version reviews one complete
    // seven-day training period.

    if(
        planDays!==7 ||
        start.getUTCDay()!==1
    ){

        throw new Error(
            "Expected a seven-day Monday-start training plan."
        );

    }


    const today=calendarDate(now);

    const status:WeeklyReviewStatus=

        today<plan.start_date

            ?"upcoming"

            :today>plan.end_date

                ?"closed"

                :"in_progress";


    // Validate and index planned workouts.

    const workoutsById=new Map(
        plan.workouts.map(
            workout=>[workout.id,workout]
        )
    );

    if(workoutsById.size!==plan.workouts.length){

        throw new Error(
            "Duplicate planned workout ID."
        );

    }

    for(const workout of plan.workouts){

        if(
            !validCalendarDate(workout.scheduled_date) ||
            workout.scheduled_date<plan.start_date ||
            workout.scheduled_date>plan.end_date
        ){

            throw new Error(
                "Workout date is outside the training plan."
            );

        }

    }


    // Retrieve valid, unique recorded running activities.

    const activitiesById=
        new Map<string,MatchingActivity>();

    const activityDates=
        new Map<string,string>();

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

        const existing=activitiesById.get(
            activity.id
        );

        if(existing){

            if(
                existing.started_at!==activity.started_at ||
                existing.distance_m!==activity.distance_m
            ){

                throw new Error(
                    "Conflicting duplicate activity."
                );

            }

            continue;
        }

        activitiesById.set(
            activity.id,
            activity
        );

        activityDates.set(
            activity.id,
            date
        );
    }


    // Validate permanent workout associations.

    const matchesByWorkout=
        new Map<string,ConfirmedWorkoutMatch>();

    const assignedActivityIds=
        new Set<string>();

    for(const match of confirmedMatches){

        if(
            matchesByWorkout.has(
                match.planned_workout_id
            ) ||
            assignedActivityIds.has(
                match.activity_id
            )
        ){

            throw new Error(
                "Conflicting confirmed workout associations."
            );

        }

        matchesByWorkout.set(
            match.planned_workout_id,
            match
        );

        assignedActivityIds.add(
            match.activity_id
        );
    }


    const counts:WorkoutReviewCounts={

        planned:0,
        confirmed:0,
        completedWithoutMatch:0,
        skipped:0,
        cancelled:0,
        upcoming:0,
        awaitingRun:0,
        noRecordedRun:0,
        needsReview:0,

    };


    let plannedDistanceM=0;

    let confirmedDistanceM=0;

    let missingPlannedDistances=0;

    let missingConfirmedActivities=0;

    const reviewReasons:string[]=[];

    const confirmedActivityIds=
        new Set<string>();


    // Review planned workout completion.

    for(const workout of plan.workouts){

        if(workout.workout_type==="rest"){
            continue;
        }

        if(workout.status==="cancelled"){

            counts.cancelled++;

            continue;
        }

        counts.planned++;


        if(validDistance(workout.planned_distance_m)){

            plannedDistanceM+=workout.planned_distance_m;

        }else{

            missingPlannedDistances++;

        }


        const match=matchesByWorkout.get(
            workout.id
        );


        if(match){

            if(workout.status!=="completed"){

                throw new Error(
                    "Confirmed workout status is inconsistent."
                );

            }

            counts.confirmed++;

            confirmedActivityIds.add(
                match.activity_id
            );

            const activity=activitiesById.get(
                match.activity_id
            );


            if(
                !activity ||

                activityDates.get(
                    match.activity_id
                )!==workout.scheduled_date
            ){

                missingConfirmedActivities++;

                continue;

            }


            if(validDistance(activity.distance_m)){

                confirmedDistanceM+=activity.distance_m;

            }

            continue;
        }


        if(workout.status==="completed"){

            counts.completedWithoutMatch++;

            continue;
        }


        if(workout.status==="skipped"){

            counts.skipped++;

            continue;
        }


        if(workout.scheduled_date>today){

            counts.upcoming++;

            continue;
        }


        const candidates=[...activitiesById.values()]

            .filter(
                activity=>

                    !assignedActivityIds.has(
                        activity.id
                    ) &&

                    activityDates.get(
                        activity.id
                    )===workout.scheduled_date
            );


        if(candidates.length>0){

            counts.needsReview++;

        }else if(workout.scheduled_date===today){

            counts.awaitingRun++;

        }else{

            counts.noRecordedRun++;

        }
    }


    // Calculate total recorded training volume.

    let recordedDistanceM=0;

    let unconfirmedDistanceM=0;

    let longestRunM=0;

    let missingDistanceRuns=0;

    let unconfirmedRuns=0;

    let restDayRuns=0;

    const runningDates=new Set<string>();


    const runningWorkoutDates=new Set(

        plan.workouts

            .filter(
                workout=>

                    workout.workout_type!=="rest" &&

                    workout.status!=="cancelled"
            )

            .map(
                workout=>workout.scheduled_date
            )

    );


    const restDates=new Set(

        plan.workouts

            .filter(
                workout=>workout.workout_type==="rest"
            )

            .map(
                workout=>workout.scheduled_date
            )

    );


    for(const activity of activitiesById.values()){

        const date=activityDates.get(activity.id)!;

        runningDates.add(date);


        const confirmed=confirmedActivityIds.has(
            activity.id
        );

        if(!confirmed){

            unconfirmedRuns++;

        }


        if(
            restDates.has(date) &&

            !runningWorkoutDates.has(date)
        ){

            restDayRuns++;

        }


        if(!validDistance(activity.distance_m)){

            missingDistanceRuns++;

            continue;

        }


        recordedDistanceM+=activity.distance_m;


        longestRunM=Math.max(
            longestRunM,
            activity.distance_m
        );


        if(!confirmed){

            unconfirmedDistanceM+=activity.distance_m;

        }
    }


    // Calculate adherence only when the required
    // distance measurements are available.

    const distanceAdherencePercent=

        plannedDistanceM>0 &&

        missingPlannedDistances===0 &&

        missingDistanceRuns===0

            ?recordedDistanceM/plannedDistanceM*100

            :null;


    const completionPercent=

        counts.planned>0

            ?counts.confirmed/counts.planned*100

            :null;


    // Identify unresolved evidence.

    if(unconfirmedRuns>0){

        reviewReasons.push(
            "Some recorded runs have not been confirmed."
        );

    }

    if(counts.completedWithoutMatch>0){

        reviewReasons.push(
            "Some completed workouts have no confirmed activity."
        );

    }

    if(missingConfirmedActivities>0){

        reviewReasons.push(
            "Some confirmed activity measurements are unavailable."
        );

    }

    if(missingDistanceRuns>0){

        reviewReasons.push(
            "Some recorded runs have missing distance measurements."
        );

    }

    if(missingPlannedDistances>0){

        reviewReasons.push(
            "Some planned workouts have no distance target."
        );

    }

    if(
        status==="closed" &&
        counts.noRecordedRun>0
    ){

        reviewReasons.push(
            "Some workouts have no recorded run."
        );

    }


    return{

        planId:plan.id,

        startDate:plan.start_date,

        endDate:plan.end_date,

        asOf:today,

        status,

        workouts:counts,

        plannedDistanceM,

        recordedDistanceM,

        confirmedDistanceM,

        unconfirmedDistanceM,

        distanceAdherencePercent,

        completionPercent,

        recordedRuns:activitiesById.size,

        runningDays:runningDates.size,

        longestRunM,

        unconfirmedRuns,

        restDayRuns,

        missingDistanceRuns,

        missingPlannedDistances,

        missingConfirmedActivities,

        requiresReview:reviewReasons.length>0,

        reviewReasons,

    };
}