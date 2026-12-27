export interface HistoricalActivity{
    id:string;
    started_at:string;
    distance_m:number|null;
    timer_time_seconds:number|null;
}

export interface WeeklyHistory{
    startDate:string;
    endDate:string;
    distanceM:number;
    durationSeconds:number;
    runCount:number;
    runningDayCount:number;
    averagePaceSecondsPerKm:number|null;
    longestRunM:number;
}

export interface TrainingBaseline{
    asOf:string;

    weeks:WeeklyHistory[];
    currentWeek:WeeklyHistory;

    totalDistanceM:number;
    totalDurationSeconds:number;
    totalRuns:number;

    averageWeeklyDistanceM:number;
    averageWeeklyRuns:number;
    averageWeeklyRunningDays:number;

    averagePaceSecondsPerKm:number|null;

    longestRunM:number;
    highestWeeklyDistanceM:number;

    activeWeeks:number;
    consistencyPercent:number;

    lastRunDate:string|null;
    daysSinceLastRun:number|null;

    historyQuality:"none"|"limited"|"established";
}


// South African calendar calculations

const dayMs=24*60*60*1000;

const timezoneOffsetMs=2*60*60*1000;


function localDay(timestamp:number){
    return Math.floor(
        (timestamp+timezoneOffsetMs)/dayMs
    );
}


function dateFromDay(day:number){
    return new Date(day*dayMs)
        .toISOString()
        .slice(0,10);
}


function mondayOfDay(day:number){
    const weekday=new Date(day*dayMs).getUTCDay();

    const daysSinceMonday=(weekday+6)%7;

    return day-daysSinceMonday;
}


function positiveNumber(
    value:number|null
):value is number{
    return (
        typeof value==="number"&&
        Number.isFinite(value)&&
        value>0
    );
}


// Determine the recent training history window

export function getHistoryWindow(
    now:Date=new Date()
){
    const today=localDay(now.getTime());

    const currentMonday=mondayOfDay(today);

    const firstMonday=currentMonday-28;

    return {
        start:new Date(
            firstMonday*dayMs-timezoneOffsetMs
        ).toISOString(),

        end:now.toISOString(),

        currentMonday,
    };
}


// Internal weekly statistics

interface WeekAccumulator{
    startDay:number;
    distanceM:number;
    durationSeconds:number;
    runCount:number;
    runningDays:Set<number>;
    paceDistanceM:number;
    paceDurationSeconds:number;
    longestRunM:number;
}


function createWeek(
    startDay:number
):WeekAccumulator{
    return {
        startDay,
        distanceM:0,
        durationSeconds:0,
        runCount:0,
        runningDays:new Set<number>(),
        paceDistanceM:0,
        paceDurationSeconds:0,
        longestRunM:0,
    };
}


function summariseWeek(
    week:WeekAccumulator
):WeeklyHistory{
    return {
        startDate:dateFromDay(week.startDay),

        endDate:dateFromDay(week.startDay+6),

        distanceM:week.distanceM,

        durationSeconds:week.durationSeconds,

        runCount:week.runCount,

        runningDayCount:week.runningDays.size,

        averagePaceSecondsPerKm:
            week.paceDistanceM>0
                ?Math.round(
                    week.paceDurationSeconds/
                    (week.paceDistanceM/1000)
                )
                :null,

        longestRunM:week.longestRunM,
    };
}


// Calculate the athlete's running baseline

export function buildTrainingBaseline(
    activities:HistoricalActivity[],
    now:Date=new Date()
):TrainingBaseline{
    const nowTimestamp=now.getTime();

    if(!Number.isFinite(nowTimestamp)){
        throw new Error("Invalid baseline calculation date.");
    }

    const today=localDay(nowTimestamp);

    const currentMonday=mondayOfDay(today);

    const firstMonday=currentMonday-28;


    // Four completed weeks plus the current week

    const weeks:WeekAccumulator[]=Array.from(
        {length:5},
        (_,index)=>createWeek(
            firstMonday+index*7
        )
    );

    const processedIds=new Set<string>();

    let latestRunDay:number|null=null;


    // Process real historical activities

    for(const activity of activities){
        if(processedIds.has(activity.id)){
            continue;
        }

        const timestamp=Date.parse(
            activity.started_at
        );

        if(
            !Number.isFinite(timestamp)||
            timestamp>nowTimestamp||
            !positiveNumber(activity.distance_m)
        ){
            continue;
        }

        const activityDay=localDay(timestamp);

        if(activityDay<firstMonday){
            continue;
        }

        const weekIndex=Math.floor(
            (activityDay-firstMonday)/7
        );

        if(weekIndex<0||weekIndex>=weeks.length){
            continue;
        }

        processedIds.add(activity.id);

        const week=weeks[weekIndex];

        const distance=activity.distance_m;

        week.distanceM+=distance;

        week.runCount++;

        week.runningDays.add(activityDay);

        week.longestRunM=Math.max(
            week.longestRunM,
            distance
        );


        // Only calculate pace from paired
        // distance and duration measurements

        if(positiveNumber(activity.timer_time_seconds)){
            const duration=activity.timer_time_seconds;

            week.durationSeconds+=duration;

            week.paceDistanceM+=distance;

            week.paceDurationSeconds+=duration;
        }

        if(
            latestRunDay===null||
            activityDay>latestRunDay
        ){
            latestRunDay=activityDay;
        }
    }


    // Exclude the incomplete current week
    // from baseline averages

    const completedWeeks=weeks.slice(0,4);

    const currentWeek=weeks[4];

    const totalDistanceM=completedWeeks.reduce(
        (total,week)=>total+week.distanceM,
        0
    );

    const totalDurationSeconds=completedWeeks.reduce(
        (total,week)=>total+week.durationSeconds,
        0
    );

    const totalRuns=completedWeeks.reduce(
        (total,week)=>total+week.runCount,
        0
    );

    const totalRunningDays=completedWeeks.reduce(
        (total,week)=>total+week.runningDays.size,
        0
    );

    const paceDistanceM=completedWeeks.reduce(
        (total,week)=>total+week.paceDistanceM,
        0
    );

    const paceDurationSeconds=completedWeeks.reduce(
        (total,week)=>total+week.paceDurationSeconds,
        0
    );

    const activeWeeks=completedWeeks.filter(
        week=>week.runCount>0
    ).length;


    // Historical data coverage heuristic

    const historyQuality:TrainingBaseline["historyQuality"]=
        totalRuns===0
            ?"none"
            :activeWeeks>=3&&totalRuns>=6
                ?"established"
                :"limited";


    return {
        asOf:now.toISOString(),

        weeks:completedWeeks.map(summariseWeek),

        currentWeek:summariseWeek(currentWeek),

        totalDistanceM,

        totalDurationSeconds,

        totalRuns,

        averageWeeklyDistanceM:
            Math.round(totalDistanceM/4),

        averageWeeklyRuns:
            totalRuns/4,

        averageWeeklyRunningDays:
            totalRunningDays/4,

        averagePaceSecondsPerKm:
            paceDistanceM>0
                ?Math.round(
                    paceDurationSeconds/
                    (paceDistanceM/1000)
                )
                :null,

        longestRunM:Math.max(
            ...completedWeeks.map(
                week=>week.longestRunM
            )
        ),

        highestWeeklyDistanceM:Math.max(
            ...completedWeeks.map(
                week=>week.distanceM
            )
        ),

        activeWeeks,

        consistencyPercent:
            activeWeeks/4*100,

        lastRunDate:
            latestRunDay===null
                ?null
                :dateFromDay(latestRunDay),

        daysSinceLastRun:
            latestRunDay===null
                ?null
                :today-latestRunDay,

        historyQuality,
    };
}