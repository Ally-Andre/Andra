import{ createClient } from "@/lib/supabase/server";

import{
    extractSustainedEfforts,
} from "./efforts";

import{
    buildAutomaticEstimate,
} from "./estimation";

import{
    calculateVdot,
} from "./fitness";

import{
    analyseActivityIntensity,
} from "./intensity";

import{
    buildEffortCalibration,
} from "./calibration";

import type{
    CalibrationSample,
} from "./calibration";


type SupabaseClient=Awaited<
    ReturnType<typeof createClient>
>;

const historyDays=28;
const pageSize=500;
const batchSize=15;

const effortDurations=[
    180,
    300,
    600,
    1200,
    1800,
    3600,
];

interface RunningActivity{
    id:string;
    name:string;
    started_at:string;
    distance_m:number|null;
    timer_time_seconds:number|null;
    average_heart_rate_bpm:number|null;
    source_metadata:unknown;
}


// Retrieve recent running history

async function getRecentActivities(
    supabase:SupabaseClient,
    userId:string,
    now:Date
){
    const startDate=new Date(
        now.getTime()-historyDays*24*60*60*1000
    );

    const activities:RunningActivity[]=[];

    let offset=0;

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
                source_metadata
            `)
            .eq("user_id",userId)
            .eq("sport","running")
            .gte("started_at",startDate.toISOString())
            .lte("started_at",now.toISOString())
            .order("started_at",{ascending:false})
            .order("id",{ascending:true})
            .range(offset,offset+pageSize-1);

        if(error){
            throw new Error(
                `Unable to retrieve running history: ${error.message}`
            );
        }

        const page=data??[];

        activities.push(...page);

        if(page.length<pageSize){
            break;
        }

        offset+=page.length;
    }

    return activities;
}


// Retrieve activity samples

async function getActivitySamples(
    supabase:SupabaseClient,
    userId:string,
    activityIds:string[]
){
    const samplesByActivity=new Map<
        string,
        CalibrationSample[]
    >();

    for(
        let batchOffset=0;
        batchOffset<activityIds.length;
        batchOffset+=batchSize
    ){
        const batch=activityIds.slice(
            batchOffset,
            batchOffset+batchSize
        );

        let offset=0;

        while(true){
            const {data,error}=await supabase
                .from("activity_samples")
                .select(`
                    activity_id,
                    elapsed_milliseconds,
                    distance_m,
                    heart_rate_bpm,
                    altitude_m
                `)
                .eq("user_id",userId)
                .in("activity_id",batch)
                .order("activity_id",{ascending:true})
                .order("sample_index",{ascending:true})
                .range(offset,offset+pageSize-1);

            if(error){
                throw new Error(
                    `Unable to retrieve activity samples: ${error.message}`
                );
            }

            const page=data??[];

            for(const sample of page){
                const existing=samplesByActivity.get(
                    sample.activity_id
                )??[];

                existing.push({
                    elapsed_milliseconds:
                        sample.elapsed_milliseconds,

                    distance_m:
                        sample.distance_m,

                    heart_rate_bpm:
                        sample.heart_rate_bpm,

                    altitude_m:
                        sample.altitude_m,
                });

                samplesByActivity.set(
                    sample.activity_id,
                    existing
                );
            }

            if(page.length<pageSize){
                break;
            }

            offset+=page.length;
        }
    }

    return samplesByActivity;
}


// Build complete performance context

export async function getAutomaticPerformanceContext(
    supabase:SupabaseClient,
    userId:string,
    now:Date=new Date()
){
    const activities=await getRecentActivities(
        supabase,
        userId,
        now
    );

    const samplesByActivity=await getActivitySamples(
        supabase,
        userId,
        activities.map(activity=>activity.id)
    );


    // Analyse each activity

    const evidence=activities.map(activity=>{
        const samples=samplesByActivity.get(
            activity.id
        )??[];

        const intensity=analyseActivityIntensity(
            activity
        );

        const efforts=extractSustainedEfforts(
            samples,
            effortDurations
        );

        return{
            activityId:activity.id,

            activityName:activity.name,

            startedAt:activity.started_at,

            recordedMaxHeartRate:
                intensity.recordedMaxHeartRate,

            recordedRestingHeartRate:
                intensity.recordedRestingHeartRate,

            garminVo2Max:
                intensity.garminVo2Max,

            samples,

            efforts,
        };
    });


    // Observed performance estimator

    const estimate=buildAutomaticEstimate(
        evidence,
        calculateVdot,
        now
    );


    // Experimental effort calibration

    const calibration=buildEffortCalibration(
        evidence,
        now
    );


    // Latest available Garmin estimate

    const latestGarmin=evidence.find(
        activity=>activity.garminVo2Max!==null
    );


    // Recent endurance evidence

    const distances=activities
        .map(activity=>activity.distance_m)
        .filter(
            (distance):distance is number=>
                distance!==null &&
                Number.isFinite(distance) &&
                distance>0
        );

    const recentDistanceM=distances.reduce(
        (total,distance)=>total+distance,
        0
    );

    const longestRecentRunM=distances.length>0
        ?Math.max(...distances)
        :null;

    return{
        estimate,

        calibration,

        garminVo2Max:
            latestGarmin?.garminVo2Max??null,

        garminVo2MaxRecordedAt:
            latestGarmin?.startedAt??null,

        recentRunCount:activities.length,

        runsWithDistance:distances.length,

        recentDistanceM,

        longestRecentRunM,
    };
}


export type PerformanceContext=Awaited<
    ReturnType<typeof getAutomaticPerformanceContext>
>;


// Preserve compatibility with the existing estimator

export async function getAutomaticPerformance(
    supabase:SupabaseClient,
    userId:string,
    now:Date=new Date()
){
    const context=await getAutomaticPerformanceContext(
        supabase,
        userId,
        now
    );

    return context.estimate;
}