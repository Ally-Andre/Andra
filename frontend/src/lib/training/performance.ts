import type{ HistoricalActivity } from "./baseline";

export interface PerformanceActivity
    extends HistoricalActivity{
    name:string;
    elapsed_time_seconds:number|null;
}

export const benchmarkDistances=[
    {
        name:"5 km",
        distanceM:5000,
    },
    {
        name:"10 km",
        distanceM:10000,
    },
    {
        name:"Half marathon",
        distanceM:21097.5,
    },
    {
        name:"Marathon",
        distanceM:42195,
    },
] as const;

export type BenchmarkDistance=
    typeof benchmarkDistances[number]["name"];


export interface PerformanceBenchmark{
    activityId:string;
    activityName:string;
    distanceCategory:BenchmarkDistance;
    startedAt:string;
    distanceM:number;
    elapsedSeconds:number;
    paceSecondsPerKm:number;
}


export interface PerformanceWindow{
    weeks:number;
    startDate:string;
    endDate:string;

    totalRuns:number;
    totalDistanceM:number;
    longestRunM:number;

    benchmarks:PerformanceBenchmark[];
}


export interface PerformanceHistory{
    asOf:string;

    recent:PerformanceWindow;

    historical:PerformanceWindow;
}


const dayMs=24*60*60*1000;


// Validate positive measurements

function positiveNumber(
    value:number|null
):value is number{
    return (
        typeof value==="number"&&
        Number.isFinite(value)&&
        value>0
    );
}


// Calculate history start date

export function getPerformanceWindow(
    weeks:number,
    now:Date=new Date()
){
    if(
        !Number.isInteger(weeks)||
        weeks<=0||
        !Number.isFinite(now.getTime())
    ){
        throw new Error("Invalid performance window.");
    }

    return {
        start:new Date(
            now.getTime()-weeks*7*dayMs
        ).toISOString(),

        end:now.toISOString(),
    };
}


// Match an activity to a standard race distance

function getDistanceCategory(
    distanceM:number
):BenchmarkDistance|null{
    const tolerance=0.02;

    const match=benchmarkDistances.find(
        benchmark=>
            Math.abs(
                distanceM-benchmark.distanceM
            )/benchmark.distanceM<=tolerance
    );

    return match?.name??null;
}


// Calculate performance history for a window

function summarisePerformance(
    activities:PerformanceActivity[],
    weeks:number,
    now:Date
):PerformanceWindow{
    const window=getPerformanceWindow(
        weeks,
        now
    );

    const startTimestamp=Date.parse(window.start);

    const endTimestamp=Date.parse(window.end);

    const processedIds=new Set<string>();

    const benchmarks:PerformanceBenchmark[]=[];

    let totalRuns=0;

    let totalDistanceM=0;

    let longestRunM=0;


    for(const activity of activities){
        if(processedIds.has(activity.id)){
            continue;
        }

        const timestamp=Date.parse(
            activity.started_at
        );

        if(
            !Number.isFinite(timestamp)||
            timestamp<startTimestamp||
            timestamp>endTimestamp||
            !positiveNumber(activity.distance_m)
        ){
            continue;
        }

        processedIds.add(activity.id);

        const distance=activity.distance_m;

        totalRuns++;

        totalDistanceM+=distance;

        longestRunM=Math.max(
            longestRunM,
            distance
        );


        // Only full activities close to a standard
        // race distance become benchmark candidates

        const category=getDistanceCategory(
            distance
        );

        if(
            !category||
            !positiveNumber(
                activity.elapsed_time_seconds
            )
        ){
            continue;
        }

        const elapsed=activity.elapsed_time_seconds;

        benchmarks.push({
            activityId:activity.id,

            activityName:activity.name,

            distanceCategory:category,

            startedAt:new Date(timestamp).toISOString(),

            distanceM:distance,

            elapsedSeconds:elapsed,

            paceSecondsPerKm:
                elapsed/(distance/1000),
        });
    }


    // Select up to three benchmark candidates
    // per standard race distance

    const selectedBenchmarks:PerformanceBenchmark[]=[];

    for(const category of benchmarkDistances){
        const candidates=benchmarks
            .filter(
                benchmark=>
                    benchmark.distanceCategory===category.name
            )
            .sort((a,b)=>
                a.paceSecondsPerKm-b.paceSecondsPerKm||
                Date.parse(b.startedAt)-
                    Date.parse(a.startedAt)||
                a.activityId.localeCompare(b.activityId)
            )
            .slice(0,3);

        selectedBenchmarks.push(...candidates);
    }


    return {
        weeks,

        startDate:window.start,

        endDate:window.end,

        totalRuns,

        totalDistanceM,

        longestRunM,

        benchmarks:selectedBenchmarks,
    };
}


// Build athlete performance history

export function buildPerformanceHistory(
    activities:PerformanceActivity[],
    now:Date=new Date()
):PerformanceHistory{
    if(!Number.isFinite(now.getTime())){
        throw new Error(
            "Invalid performance calculation date."
        );
    }

    return {
        asOf:now.toISOString(),

        recent:summarisePerformance(
            activities,
            12,
            now
        ),

        historical:summarisePerformance(
            activities,
            26,
            now
        ),
    };
}