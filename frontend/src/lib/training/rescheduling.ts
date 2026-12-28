export interface RescheduleWorkout{
    id:string;
    scheduled_date:string;
    workout_type:string;
    title:string;
    planned_distance_m:number|null;
    status:string;
}
export interface ReschedulePlan{
    id:string;
    start_date:string;
    end_date:string;
    status:string;
    workouts:ReadonlyArray<RescheduleWorkout>;
}
export interface RescheduleActivity{
    started_at:string;
}
export interface RescheduleMatch{
    planned_workout_id:string;
}
export type RescheduleResult=
    |{
        status:"available";
        planId:string;
        workout:RescheduleWorkout;
        restDay:RescheduleWorkout;
    }
    |{
        status:"unavailable";
        reason:string;
    };
const DAY=86400000;
function dateNumber(value:string){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)){
        return NaN;
    }
    const time=Date.parse(
        value+"T00:00:00Z"
    );
    return Number.isFinite(time)&&
        new Date(time).toISOString().slice(0,10)===value
            ?time/DAY
            :NaN;
}
function dayOfWeek(day:number){
    return (
        (
            new Date(day*DAY).getUTCDay()+6
        )%7
    )+1;
}
function unavailable(
    reason:string
):RescheduleResult{
    return{
        status:"unavailable",
        reason,
    };
}
export function suggestWorkoutReschedule(
    plan:ReschedulePlan,
    activities:ReadonlyArray<RescheduleActivity>,
    matches:ReadonlyArray<RescheduleMatch>,
    preferredDays:readonly number[],
    now:Date
):RescheduleResult{
    const start=dateNumber(plan.start_date);
    const end=dateNumber(plan.end_date);
    const today=Math.floor(
        (now.getTime()+7200000)/DAY
    );
    // Only reschedule current approved weeks.
    if(
        plan.status!=="active"||
        !Number.isFinite(today)||
        !Number.isFinite(start)||
        !Number.isFinite(end)||
        end-start!==6||
        dayOfWeek(start)!==1||
        today<start||
        today>end
    ){
        return unavailable(
            "Only an active training week can be rescheduled."
        );
    }
    if(
        !Array.isArray(preferredDays)||
        preferredDays.length===0||
        preferredDays.some(
            day=>
                !Number.isInteger(day)||
                day<1||
                day>7
        )
    ){
        return unavailable(
            "Valid preferred running days are required."
        );
    }
    // Build the existing weekly calendar.
    const schedule=new Map<
        number,
        RescheduleWorkout
    >();
    for(const workout of plan.workouts){
        const date=dateNumber(
            workout.scheduled_date
        );
        if(
            !Number.isFinite(date)||
            date<start||
            date>end||
            schedule.has(date)
        ){
            return unavailable(
                "The saved training schedule requires review."
            );
        }
        schedule.set(
            date,
            workout
        );
    }
    if(
        schedule.size!==7||
        new Set(
            plan.workouts.map(workout=>workout.id)
        ).size!==7
    ){
        return unavailable(
            "A complete seven-day schedule is required."
        );
    }
    // Protect existing workout associations.
    const matched=new Set(
        matches.map(
            match=>match.planned_workout_id
        )
    );
    // Protect recorded running dates.
    const actualDays=new Set<number>();
    for(const activity of activities){
        const time=Date.parse(
            activity.started_at
        );
        if(!Number.isFinite(time)){
            return unavailable(
                "Recorded activity dates require review."
            );
        }
        actualDays.add(
            Math.floor(
                (time+7200000)/DAY
            )
        );
    }
    function isRunning(
        workout:RescheduleWorkout
    ){
        return workout.workout_type!=="rest";
    }
    // Identify eligible missed workouts.
    const missed=[...schedule.entries()]
        .filter(([date,workout])=>
            date<today&&
            ["easy","long","recovery"].includes(
                workout.workout_type
            )&&
            workout.status==="scheduled"&&
            workout.planned_distance_m!==null&&
            Number.isFinite(
                workout.planned_distance_m
            )&&
            workout.planned_distance_m>0&&
            !matched.has(workout.id)&&
            !actualDays.has(date)
        )
        .sort((a,b)=>a[0]-b[0]);
    if(missed.length===0){
        return unavailable(
            "No unmatched past running workout is eligible to move."
        );
    }
    // Find future rest days on which the athlete
    // is normally available to run.
    const futureRest=[...schedule.entries()]
        .filter(([date,workout])=>
            date>today&&
            workout.workout_type==="rest"&&
            workout.status==="scheduled"&&
            (
                workout.planned_distance_m===0||
                workout.planned_distance_m===null
            )&&
            preferredDays.includes(
                dayOfWeek(date)
            )&&
            !matched.has(workout.id)&&
            !actualDays.has(date)
        )
        .sort((a,b)=>a[0]-b[0]);
    // Propose one move at a time.
    for(const[oldDate,workout]of missed){
        for(const[newDate,restDay]of futureRest){
            const previous=
                newDate===start
                    ?end
                    :newDate-1;
            const next=
                newDate===end
                    ?start
                    :newDate+1;
            const neighbours=
                [previous,next].filter(
                    date=>date!==oldDate
                );
            // Avoid consecutive scheduled runs.
            if(
                neighbours.some(date=>{
                    const neighbour=
                        schedule.get(date);
                    return neighbour!==undefined&&
                        isRunning(neighbour);
                })
            ){
                continue;
            }
            // Avoid adjacent recorded runs.
            if(
                [
                    newDate-1,
                    newDate,
                    newDate+1,
                ].some(
                    date=>actualDays.has(date)
                )
            ){
                continue;
            }
            // Protect the boundary with the
            // following training week.
            if(
                newDate===end&&
                preferredDays.includes(1)
            ){
                continue;
            }
            return{
                status:"available",
                planId:plan.id,
                workout,
                restDay,
            };
        }
    }
    return unavailable(
        "No remaining preferred running day can accommodate a missed workout without compressing the schedule."
    );
}