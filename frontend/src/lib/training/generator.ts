import type{ TrainingBaseline } from "./baseline";


// Athlete settings required by the generator

export interface GeneratorProfile{
    running_days:number[];
    long_run_day:number|null;
    weekly_distance_m:number|null;
}


// Optional race goal

export interface GeneratorGoal{
    id:string;
    race_date:string|null;
}


// Initial workout types

export type DraftWorkoutType=
    |"easy"
    |"rest";


// Individual workout steps

export interface DraftWorkoutStep{
    step_order:number;
    step_type:"easy";
    title:string;
    distance_m:number;
    duration_seconds:null;
    fastest_pace_seconds_per_km:null;
    slowest_pace_seconds_per_km:null;
    target_hr_min:null;
    target_hr_max:null;
    instructions:string;
}


// Scheduled draft workout

export interface DraftWorkout{
    scheduled_date:string;
    week_number:number;
    workout_type:DraftWorkoutType;
    title:string;
    description:string;
    planned_distance_m:number;
    planned_duration_seconds:null;
    status:"scheduled";
    steps:DraftWorkoutStep[];
}


// Draft training plan

export interface DraftTrainingPlan{
    race_goal_id:string|null;
    name:string;
    start_date:string;
    end_date:string;
    status:"draft";
    totalDistanceM:number;
    runningDays:number[];
    workouts:DraftWorkout[];
    reasoning:string[];
}


// Generator result

export type GeneratorResult=
    |{
        status:"available";
        plan:DraftTrainingPlan;
    }
    |{
        status:"review_required";
        reason:string;
    };


// Calendar utilities

const dayMs=24*60*60*1000;
const timezoneOffsetMs=2*60*60*1000;

function localDay(timestamp:number){
    return Math.floor(
        (timestamp+timezoneOffsetMs)/dayMs
    );
}


function dateFromDay(day:number){
    return new Date(
        day*dayMs
    ).toISOString().slice(0,10);
}


function parseDate(value:string):number|null{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)){
        return null;
    }

    const timestamp=Date.parse(
        `${value}T00:00:00Z`
    );

    if(!Number.isFinite(timestamp)){
        return null;
    }

    const day=timestamp/dayMs;

    return dateFromDay(day)===value
        ?day
        :null;
}


function getMonday(day:number){
    const weekday=new Date(
        day*dayMs
    ).getUTCDay();

    return day-((weekday+6)%7);
}


function roundDistance(value:number){
    return Math.floor(value/100)*100;
}


function review(reason:string):GeneratorResult{
    return {
        status:"review_required",
        reason,
    };
}


// Validate preferred running days

function validRunningDays(days:number[]){
    return (
        Array.isArray(days) &&
        days.length>0 &&
        days.length<=7 &&
        new Set(days).size===days.length &&
        days.every(
            day=>Number.isInteger(day)&&day>=1&&day<=7
        )
    );
}


// Calculate gaps between running days

function scheduleGaps(days:number[]){
    if(days.length===1){
        return [7];
    }

    return days.map((day,index)=>{

        const next=days[index+1]
            ??days[0]+7;

        return next-day;
    });
}


// Select a suitable subset of preferred days
//
// Initial drafts avoid consecutive running days,
// including the Sunday-to-Monday boundary.

function chooseRunningDays(
    preferredDays:number[],
    maximumDays:number,
    preferredLongDay:number|null
){
    const options=[...preferredDays].sort(
        (first,second)=>first-second
    );

    let best:number[]=[];

    let bestScore=-Infinity;

    const combinations=1<<options.length;

    for(let mask=1;mask<combinations;mask++){

        const selected=options.filter(
            (_,index)=>(mask&(1<<index))!==0
        );

        if(selected.length>maximumDays){
            continue;
        }

        const gaps=scheduleGaps(selected);

        if(gaps.some(gap=>gap<2)){
            continue;
        }

        const includesPreferredLongDay=
            preferredLongDay!==null &&
            selected.includes(preferredLongDay);

        const smallestGap=Math.min(...gaps);

        // Prefer more suitable running days,
        // then the athlete's preferred long-run day,
        // then more evenly separated sessions.

        const score=
            selected.length*1000+
            (includesPreferredLongDay?100:0)+
            smallestGap;

        if(score>bestScore){
            best=selected;
            bestScore=score;
        }
    }

    return best;
}


// Allocate distance without increasing
// the athlete's observed starting volume.

function distributeDistance(
    totalDistance:number,
    runningDayCount:number,
    maximumRunDistance:number
){
    const totalUnits=Math.floor(
        totalDistance/100
    );

    const maximumUnits=Math.floor(
        maximumRunDistance/100
    );

    const units=Math.min(
        totalUnits,
        maximumUnits*runningDayCount
    );

    const baseUnits=Math.floor(
        units/runningDayCount
    );

    const remainder=units%runningDayCount;

    return Array.from(
        {length:runningDayCount},
        (_,index)=>(
            baseUnits+(index<remainder?1:0)
        )*100
    );
}


// Generate a seven-day base-training draft

export function generateTrainingDraft(
    baseline:TrainingBaseline,
    profile:GeneratorProfile|null,
    goal:GeneratorGoal|null=null
):GeneratorResult{

    if(!profile){
        return review(
            "Complete your athlete settings before generating a training plan."
        );
    }

    if(!validRunningDays(profile.running_days)){
        return review(
            "Your preferred running days are invalid."
        );
    }

    if(
        profile.long_run_day!==null &&
        !profile.running_days.includes(
            profile.long_run_day
        )
    ){
        return review(
            "Your preferred long-run day must be one of your running days."
        );
    }

    if(
        profile.weekly_distance_m!==null &&
        (
            !Number.isFinite(profile.weekly_distance_m) ||
            profile.weekly_distance_m<0
        )
    ){
        return review(
            "Your preferred weekly distance is invalid."
        );
    }

    if(profile.weekly_distance_m===0){
        return review(
            "Your preferred weekly distance is zero."
        );
    }


    // Require recent running evidence

    if(
        baseline.activeWeeks<2 ||
        baseline.totalRuns<3
    ){
        return review(
            "At least two active completed weeks and three recorded runs are required for an automatic base-training draft."
        );
    }

    if(
        baseline.daysSinceLastRun===null ||
        baseline.daysSinceLastRun>14
    ){
        return review(
            "Your most recent recorded run is too old for an automatic starting-volume estimate."
        );
    }

    const latestWeek=baseline.weeks[
        baseline.weeks.length-1
    ];

    if(
        !latestWeek ||
        latestWeek.distanceM<=0 ||
        latestWeek.runningDayCount<=0
    ){
        return review(
            "No running was recorded in the most recent completed week. Review your starting workload first."
        );
    }


    // Choose the first available full calendar week

    const timestamp=Date.parse(
        baseline.asOf
    );

    if(!Number.isFinite(timestamp)){
        return review(
            "The training baseline date is invalid."
        );
    }

    const today=localDay(timestamp);

    const currentMonday=getMonday(today);

    const startDay=
        today===currentMonday &&
        baseline.currentWeek.runCount===0
            ?currentMonday
            :currentMonday+7;

    const endDay=startDay+6;


    // Do not generate a base-training week
    // across or after the saved race date.

    if(goal?.race_date!==null&&goal?.race_date!==undefined){

        const raceDay=parseDate(goal.race_date);

        if(raceDay===null){
            return review(
                "Your saved race date is invalid."
            );
        }

        if(raceDay<=endDay){
            return review(
                "Your race date requires a race-specific plan rather than an automatic base-training week."
            );
        }
    }


    // Limit running frequency to recent experience

    const activeWeeks=baseline.weeks.filter(
        week=>week.runningDayCount>0
    );

    const averageActiveRunningDays=
        activeWeeks.reduce(
            (sum,week)=>sum+week.runningDayCount,
            0
        )/activeWeeks.length;

    const maximumRunningDays=Math.min(
        3,
        latestWeek.runningDayCount,
        Math.floor(averageActiveRunningDays),
        profile.running_days.length
    );

    if(
        !Number.isFinite(maximumRunningDays) ||
        maximumRunningDays<1
    ){
        return review(
            "Insufficient running-frequency evidence."
        );
    }

    const runningDays=chooseRunningDays(
        profile.running_days,
        maximumRunningDays,
        profile.long_run_day
    );

    if(runningDays.length===0){
        return review(
            "No suitable schedule could be generated from your preferred running days."
        );
    }


    // Determine the initial volume ceiling
    //
    // Never use the race goal to increase volume.
    // Never exceed the recent completed-week average
    // or the most recent completed week's distance.

    const distanceLimits=[
        baseline.averageWeeklyDistanceM,
        latestWeek.distanceM,
        latestWeek.longestRunM*runningDays.length,
    ];

    if(profile.weekly_distance_m!==null){
        distanceLimits.push(
            profile.weekly_distance_m
        );
    }

    const weeklyDistance=roundDistance(
        Math.min(...distanceLimits)
    );

    const maximumRunDistance=roundDistance(
        latestWeek.longestRunM
    );

    if(
        !Number.isFinite(weeklyDistance) ||
        weeklyDistance<=0 ||
        !Number.isFinite(maximumRunDistance) ||
        maximumRunDistance<=0
    ){
        return review(
            "Insufficient distance evidence for a training draft."
        );
    }


    // Allocate individual workout distances

    const distances=distributeDistance(
        weeklyDistance,
        runningDays.length,
        maximumRunDistance
    );

    if(distances.some(distance=>distance<500)){
        return review(
            "The calculated workout distances are too small for this generator. Manual review is required."
        );
    }

    const distanceByDay=new Map<number,number>();

    runningDays.forEach((day,index)=>{
        distanceByDay.set(
            day,
            distances[index]
        );
    });


    // Create seven scheduled calendar entries

    const workouts:DraftWorkout[]=Array.from(
        {length:7},
        (_,index)=>{

            const day=index+1;

            const scheduledDate=dateFromDay(
                startDay+index
            );

            const distance=distanceByDay.get(day);

            if(distance===undefined){
                return {
                    scheduled_date:scheduledDate,
                    week_number:1,
                    workout_type:"rest",
                    title:"Rest day",
                    description:
                        "No running workout is scheduled.",
                    planned_distance_m:0,
                    planned_duration_seconds:null,
                    status:"scheduled",
                    steps:[],
                };
            }

            return {
                scheduled_date:scheduledDate,
                week_number:1,
                workout_type:"easy",
                title:"Easy run",
                description:
                    "Keep the effort comfortable. Distance is a flexible target, not a requirement.",
                planned_distance_m:distance,
                planned_duration_seconds:null,
                status:"scheduled",
                steps:[
                    {
                        step_order:1,
                        step_type:"easy",
                        title:"Comfortable running",
                        distance_m:distance,
                        duration_seconds:null,
                        fastest_pace_seconds_per_km:null,
                        slowest_pace_seconds_per_km:null,
                        target_hr_min:null,
                        target_hr_max:null,
                        instructions:
                            "Run at a comfortable conversational effort. Shorten or stop the session if needed.",
                    },
                ],
            };
        }
    );

    const totalDistanceM=workouts.reduce(
        (sum,workout)=>sum+workout.planned_distance_m,
        0
    );


    // Record the reasons behind the plan

    const reasoning=[
        "Starting volume is capped by the previous four completed weeks and the latest completed week.",

        "Running frequency is limited to recently observed running frequency, with a maximum of three running days for this initial generator.",

        "Workouts use preferred running days where possible, without scheduling consecutive running days.",

        "Individual workout distances do not exceed the longest run in the latest completed week.",

        "No speed workouts or numerical intensity targets are prescribed by this initial generator.",

        "The plan remains a draft until reviewed.",
    ];

    if(baseline.historyQuality==="limited"){
        reasoning.push(
            "Recent running history is limited, so no automatic volume progression is included."
        );
    }

    if(
        profile.long_run_day!==null &&
        runningDays.includes(profile.long_run_day)
    ){
        reasoning.push(
            "The preferred long-run day has been retained as an easy running day. A dedicated long run has not yet been prescribed."
        );
    }

    if(goal){
        reasoning.push(
            "Your saved race goal is associated with this draft, but race-specific preparation is not yet included."
        );
    }

    return {
        status:"available",

        plan:{
            race_goal_id:goal?.id??null,
            name:"Base training",
            start_date:dateFromDay(startDay),
            end_date:dateFromDay(endDay),
            status:"draft",
            totalDistanceM,
            runningDays,
            workouts,
            reasoning,
        },
    };
}