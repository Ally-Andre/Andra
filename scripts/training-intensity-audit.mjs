import{ createClient } from "@supabase/supabase-js";

import{
    analyseActivityIntensity,
} from "../frontend/src/lib/training/intensity.ts";

const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey=
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;
const password=process.env.ANDRA_LOGIN_PASSWORD;

const pageSize=500;


// Formatting helpers

function formatPercentage(value){
    return Number.isFinite(value)
        ?`${(value*100).toFixed(1)}%`
        :"—";
}

function formatDate(value){
    return new Intl.DateTimeFormat("en-GB",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}

function formatClassification(value){
    const labels={
        low_zone_dominant:"Low-zone dominant",
        middle_zone_dominant:"Middle-zone dominant",
        high_zone_dominant:"High-zone dominant",
        mixed:"Mixed",
        unknown:"Unknown",
    };

    return labels[value]??"Unknown";
}


// Authenticate athlete

async function authenticate(){
    if(
        !supabaseUrl ||
        !supabaseKey ||
        !email ||
        !password
    ){
        throw new Error(
            "Missing required environment variables."
        );
    }

    const supabase=createClient(
        supabaseUrl,
        supabaseKey,
        {
            auth:{
                persistSession:false,
                autoRefreshToken:false,
                detectSessionInUrl:false,
            },
        }
    );

    const {error:authError}=
        await supabase.auth.signInWithPassword({
            email,
            password,
        });

    if(authError){
        throw new Error(authError.message);
    }

    const {
        data:{user},
        error:userError,
    }=await supabase.auth.getUser();

    if(userError||!user){
        throw new Error(
            "Unable to verify athlete identity."
        );
    }

    console.log("Athlete authenticated successfully.");

    return{
        supabase,
        user,
    };
}


// Retrieve running history

async function retrieveActivities(
    supabase,
    userId
){
    const activities=[];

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
            .order("started_at",{ascending:false})
            .order("id",{ascending:true})
            .range(offset,offset+pageSize-1);

        if(error){
            throw new Error(error.message);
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


// Display individual activity analysis

function printActivities(results){
    console.log("\nRecent activity intensity analysis:");

    console.table(
        results.slice(0,15).map(({activity,analysis})=>({
            date:formatDate(activity.started_at),

            activity:activity.name,

            distance:Number.isFinite(activity.distance_m)
                ?`${(activity.distance_m/1000).toFixed(2)} km`
                :"—",

            average_hr:
                activity.average_heart_rate_bpm??"—",

            low_zones:formatPercentage(
                analysis.lowZoneFraction
            ),

            middle_zone:formatPercentage(
                analysis.middleZoneFraction
            ),

            high_zones:formatPercentage(
                analysis.highZoneFraction
            ),

            coverage:formatPercentage(
                analysis.zoneCoverage
            ),

            classification:formatClassification(
                analysis.classification
            ),
        }))
    );
}


// Display fitness and heart rate evidence

function printFitnessEvidence(results){
    console.log("\nRecent fitness and heart rate evidence:");

    console.table(
        results.slice(0,10).map(({activity,analysis})=>({
            date:formatDate(activity.started_at),

            garmin_vo2_max:
                analysis.garminVo2Max??"—",

            average_hr:
                activity.average_heart_rate_bpm??"—",

            recorded_max_hr:
                analysis.recordedMaxHeartRate??"—",

            recorded_resting_hr:
                analysis.recordedRestingHeartRate??"—",

            hr_reserve:formatPercentage(
                analysis.heartRateReserveFraction
            ),
        }))
    );
}


// Display classification summary

function printClassificationSummary(results){
    const counts={
        low_zone_dominant:0,
        middle_zone_dominant:0,
        high_zone_dominant:0,
        mixed:0,
        unknown:0,
    };

    for(const {analysis} of results){
        counts[analysis.classification]++;
    }

    console.log("\nHistorical intensity classifications:");

    console.table(
        Object.entries(counts).map(
            ([classification,count])=>({
                classification:formatClassification(
                    classification
                ),

                activities:count,

                percentage:formatPercentage(
                    count/results.length
                ),
            })
        )
    );
}


// Display combined zone distribution

function printZoneDistribution(results,label){
    const available=results.filter(
        result=>result.analysis.status==="available"
    );

    const zones=[0,0,0,0,0];

    for(const {analysis} of available){
        if(!analysis.zoneSeconds){
            continue;
        }

        for(let index=0;index<5;index++){
            zones[index]+=analysis.zoneSeconds[index];
        }
    }

    const totalSeconds=zones.reduce(
        (total,seconds)=>total+seconds,
        0
    );

    console.log(`\n${label}:`);

    if(totalSeconds===0){
        console.log("No qualifying zone durations.");

        return;
    }

    console.log(
        `Activities included: ${available.length}/${results.length}`
    );

    console.table(
        zones.map((seconds,index)=>({
            zone:index+1,

            minutes:(seconds/60).toFixed(1),

            percentage:formatPercentage(
                seconds/totalSeconds
            ),
        }))
    );

    console.table({
        low_zone_time:formatPercentage(
            (zones[0]+zones[1])/totalSeconds
        ),

        middle_zone_time:formatPercentage(
            zones[2]/totalSeconds
        ),

        high_zone_time:formatPercentage(
            (zones[3]+zones[4])/totalSeconds
        ),
    });
}


// Display measurement quality

function printQualitySummary(results){
    console.log("\nIntensity analysis quality:");

    console.table({
        total_activities:results.length,

        available:results.filter(
            result=>result.analysis.status==="available"
        ).length,

        insufficient_data:results.filter(
            result=>result.analysis.status==="insufficient_data"
        ).length,

        inconsistent_data:results.filter(
            result=>result.analysis.status==="inconsistent_data"
        ).length,

        with_vo2_max:results.filter(
            result=>result.analysis.garminVo2Max!==null
        ).length,

        with_recorded_hr_settings:results.filter(
            result=>
                result.analysis.recordedMaxHeartRate!==null &&
                result.analysis.recordedRestingHeartRate!==null
        ).length,
    });

    const unavailable=results.filter(
        result=>result.analysis.status!=="available"
    );

    if(unavailable.length>0){
        console.log("\nActivities requiring review:");

        console.table(
            unavailable.map(({activity,analysis})=>({
                date:formatDate(activity.started_at),

                activity:activity.name,

                coverage:formatPercentage(
                    analysis.zoneCoverage
                ),

                reason:analysis.message,
            }))
        );
    }
}


// Main intensity audit

async function main(){
    console.log("Andra training intensity analysis");
    console.log("Mode: READ ONLY\n");

    const {supabase,user}=await authenticate();

    const activities=await retrieveActivities(
        supabase,
        user.id
    );

    console.log(
        `Retrieved ${activities.length} running activities.`
    );

    if(activities.length===0){
        console.log("No running activities available.");

        return;
    }

    const results=activities.map(activity=>({
        activity,

        analysis:analyseActivityIntensity(
            activity
        ),
    }));

    printActivities(results);

    printFitnessEvidence(results);

    printClassificationSummary(results);

    printZoneDistribution(
        results,
        "Historical recorded zone distribution"
    );


    // Analyse the last 28 days separately

    const now=Date.now();

    const recentStart=
        now-28*24*60*60*1000;

    const recent=results.filter(({activity})=>{
        const startedAt=new Date(
            activity.started_at
        ).getTime();

        return (
            startedAt>=recentStart &&
            startedAt<=now
        );
    });

    printZoneDistribution(
        recent,
        "Recent 28-day recorded zone distribution"
    );

    printQualitySummary(results);

    console.log(
        "\nZone classifications describe recorded intensity."
    );

    console.log(
        "Historical zone settings may differ between activities."
    );

    console.log(
        "Workout purpose and race effort have not yet been inferred."
    );

    console.log(
        "\nNo database records have been modified."
    );

    console.log(
        "\nTraining intensity analysis complete!"
    );
}


// Execute audit

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});