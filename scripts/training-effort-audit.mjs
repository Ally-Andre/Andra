import{ createClient } from "@supabase/supabase-js";

import{
    extractSustainedEfforts,
} from "../frontend/src/lib/training/efforts.ts";

import{
    buildAutomaticEstimate,
} from "../frontend/src/lib/training/estimation.ts";

import{
    calculateVdot,
    predictRaceTime,
} from "../frontend/src/lib/training/fitness.ts";


// Configuration

const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;
const password=process.env.ANDRA_LOGIN_PASSWORD;

const historyWeeks=12;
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

const raceDistances=[
    {name:"5 km",distanceM:5000},
    {name:"10 km",distanceM:10000},
    {name:"Half marathon",distanceM:21097.5},
    {name:"Marathon",distanceM:42195},
];


// Formatting helpers

function formatDate(value){
    return new Intl.DateTimeFormat("en-GB",{
        day:"2-digit",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}

function formatDistance(metres){
    if(!Number.isFinite(metres)){
        return "—";
    }

    return `${(metres/1000).toFixed(2)} km`;
}

function formatPace(seconds){
    if(!Number.isFinite(seconds)||seconds<=0){
        return "—";
    }

    const rounded=Math.round(seconds);
    const minutes=Math.floor(rounded/60);
    const remainder=rounded%60;

    return `${minutes}:${String(remainder).padStart(2,"0")}/km`;
}

function formatDuration(seconds){
    if(!Number.isFinite(seconds)||seconds<=0){
        return "—";
    }

    const rounded=Math.round(seconds);

    const hours=Math.floor(rounded/3600);
    const minutes=Math.floor((rounded%3600)/60);
    const remainder=rounded%60;

    return [
        hours,
        minutes,
        remainder,
    ].map(value=>String(value).padStart(2,"0")).join(":");
}

function formatCoverage(coverage){
    if(!Number.isFinite(coverage)){
        return "—";
    }

    return `${(coverage*100).toFixed(1)}%`;
}

function formatHeartRate(value){
    return Number.isFinite(value)
        ?Math.round(value)
        :"—";
}


// Validate environment

function validateEnvironment(){
    const required={
        NEXT_PUBLIC_SUPABASE_URL:supabaseUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:supabaseKey,
        ANDRA_LOGIN_EMAIL:email,
        ANDRA_LOGIN_PASSWORD:password,
    };

    for(const [name,value] of Object.entries(required)){
        if(!value){
            throw new Error(`${name} is missing.`);
        }
    }
}


// Supabase authentication

async function authenticate(){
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

    const {error:signInError}=await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if(signInError){
        throw new Error(
            `Authentication failed: ${signInError.message}`
        );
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

    return {
        supabase,
        user,
    };
}


// Paginated database retrieval

async function fetchAllRows(createQuery){
    const rows=[];

    let offset=0;

    while(true){
        const {data,error}=await createQuery().range(
            offset,
            offset+pageSize-1
        );

        if(error){
            throw new Error(error.message);
        }

        const page=data??[];

        rows.push(...page);

        if(page.length<pageSize){
            break;
        }

        offset+=page.length;
    }

    return rows;
}


// Retrieve recent running activities

async function retrieveActivities(supabase,userId,now){
    const historyStart=new Date(
        now.getTime()-historyWeeks*7*24*60*60*1000
    );

    return fetchAllRows(
        ()=>supabase
            .from("activities")
            .select(`
                id,
                name,
                started_at,
                sport,
                activity_type,
                distance_m,
                elapsed_time_seconds,
                timer_time_seconds,
                moving_time_seconds,
                average_heart_rate_bpm,
                max_heart_rate_bpm,
                aerobic_training_effect,
                anaerobic_training_effect,
                training_load,
                perceived_effort,
                elevation_gain_m
            `)
            .eq("user_id",userId)
            .eq("sport","running")
            .gte("started_at",historyStart.toISOString())
            .lte("started_at",now.toISOString())
            .order("started_at",{ascending:false})
            .order("id",{ascending:true})
    );
}


// Retrieve samples and laps

async function retrieveActivityData(
    supabase,
    userId,
    activities
){
    const activityIds=activities.map(
        activity=>activity.id
    );

    const samples=[];
    const laps=[];

    const totalBatches=Math.ceil(
        activityIds.length/batchSize
    );

    for(
        let offset=0;
        offset<activityIds.length;
        offset+=batchSize
    ){
        const batch=activityIds.slice(
            offset,
            offset+batchSize
        );

        const batchNumber=Math.floor(
            offset/batchSize
        )+1;

        console.log(
            `Retrieving activity data batch ${batchNumber}/${totalBatches}...`
        );

        const [batchSamples,batchLaps]=await Promise.all([
            fetchAllRows(
                ()=>supabase
                    .from("activity_samples")
                    .select(`
                        activity_id,
                        sample_index,
                        elapsed_milliseconds,
                        distance_m,
                        speed_mps,
                        heart_rate_bpm,
                        cadence_spm,
                        altitude_m
                    `)
                    .eq("user_id",userId)
                    .in("activity_id",batch)
                    .order("activity_id",{ascending:true})
                    .order("sample_index",{ascending:true})
            ),

            fetchAllRows(
                ()=>supabase
                    .from("activity_laps")
                    .select(`
                        activity_id,
                        lap_number,
                        distance_m,
                        elapsed_time_seconds,
                        timer_time_seconds,
                        moving_time_seconds,
                        average_heart_rate_bpm,
                        average_speed_mps,
                        source_lap_type,
                        source_workout_step_index
                    `)
                    .eq("user_id",userId)
                    .in("activity_id",batch)
                    .order("activity_id",{ascending:true})
                    .order("lap_number",{ascending:true})
            ),
        ]);

        samples.push(...batchSamples);
        laps.push(...batchLaps);
    }

    return{
        samples,
        laps,
    };
}


// Group database records by activity

function groupByActivity(records){
    const groups=new Map();

    for(const record of records){
        const activityId=record.activity_id;

        if(!groups.has(activityId)){
            groups.set(activityId,[]);
        }

        groups.get(activityId).push(record);
    }

    return groups;
}


// Inspect available measurements

function printMeasurementCoverage(activities){
    const fields=[
        "activity_type",
        "average_heart_rate_bpm",
        "max_heart_rate_bpm",
        "aerobic_training_effect",
        "anaerobic_training_effect",
        "training_load",
        "perceived_effort",
        "elevation_gain_m",
    ];

    const coverage=fields.map(field=>{
        const available=activities.filter(activity=>
            activity[field]!==null &&
            activity[field]!==undefined
        ).length;

        return{
            measurement:field,
            available,
            total:activities.length,
            coverage:formatCoverage(
                activities.length>0
                    ?available/activities.length
                    :0
            ),
        };
    });

    console.log("\nActivity measurement coverage:");

    console.table(coverage);
}


// Inspect activity and lap classifications

function countValues(records,field){
    const counts=new Map();

    for(const record of records){
        const value=record[field]??"Unknown";

        counts.set(
            value,
            (counts.get(value)??0)+1
        );
    }

    return Array.from(
        counts.entries(),
        ([type,count])=>({
            type,
            count,
        })
    ).sort((a,b)=>b.count-a.count);
}

function printClassifications(activities,laps){
    console.log("\nAvailable activity types:");

    console.table(
        countValues(
            activities,
            "activity_type"
        )
    );

    console.log("\nAvailable lap types:");

    console.table(
        countValues(
            laps,
            "source_lap_type"
        )
    );

    const indexedLaps=laps.filter(lap=>
        lap.source_workout_step_index!==null &&
        lap.source_workout_step_index!==undefined
    );

    console.log(
        `Laps with workout step indexes: ${indexedLaps.length}`
    );
}


// Extract sustained efforts from every run

function analyseActivities(
    activities,
    samples,
    laps
){
    const samplesByActivity=groupByActivity(samples);
    const lapsByActivity=groupByActivity(laps);

    return activities.map(activity=>{
        const activitySamples=
            samplesByActivity.get(activity.id)??[];

        const activityLaps=
            lapsByActivity.get(activity.id)??[];

        const efforts=extractSustainedEfforts(
            activitySamples,
            effortDurations
        );

        return{
            activity,
            samples:activitySamples,
            laps:activityLaps,
            efforts,
        };
    });
}


// Print recent activity analysis

function printActivityAnalysis(results){
    console.log("\nLatest analysed activities:");

    console.table(
        results.slice(0,15).map(result=>{
            const bestFiveMinutes=result.efforts.find(
                effort=>effort.durationSeconds===300
            );

            return{
                activity:result.activity.name,
                date:formatDate(
                    result.activity.started_at
                ),
                distance:formatDistance(
                    result.activity.distance_m
                ),
                average_hr:formatHeartRate(
                    result.activity.average_heart_rate_bpm
                ),
                samples:result.samples.length,
                efforts:result.efforts.length,
                best_5min_pace:formatPace(
                    bestFiveMinutes?.paceSecondsPerKm
                ),
            };
        })
    );
}


// Find strongest observed effort for each duration

function printBestEfforts(results){
    const allEfforts=results.flatMap(result=>
        result.efforts.map(effort=>({
            ...effort,
            activityName:result.activity.name,
            startedAt:result.activity.started_at,
        }))
    );

    const bestEfforts=[];

    for(const duration of effortDurations){
        const candidates=allEfforts.filter(
            effort=>effort.durationSeconds===duration
        );

        if(candidates.length===0){
            continue;
        }

        candidates.sort(
            (a,b)=>b.distanceM-a.distanceM
        );

        const best=candidates[0];

        bestEfforts.push({
            duration:`${duration/60} min`,
            distance:formatDistance(best.distanceM),
            pace:formatPace(best.paceSecondsPerKm),
            heart_rate:formatHeartRate(
                best.averageHeartRate
            ),
            hr_coverage:formatCoverage(
                best.heartRateCoverage
            ),
            activity:best.activityName,
            date:formatDate(best.startedAt),
        });
    }

    console.log("\nBest observed sustained efforts:");

    if(bestEfforts.length===0){
        console.log("No qualifying efforts found.");

        return;
    }

    console.table(bestEfforts);
}


// Print extraction summary

function printExtractionSummary(
    results,
    samples,
    laps
){
    const totalEfforts=results.reduce(
        (total,result)=>total+result.efforts.length,
        0
    );

    console.log("\nAutomatic effort extraction summary:");

    console.table({
        activities:results.length,

        activities_with_samples:results.filter(
            result=>result.samples.length>0
        ).length,

        activities_with_efforts:results.filter(
            result=>result.efforts.length>0
        ).length,

        samples:samples.length,

        laps:laps.length,

        extracted_efforts:totalEfforts,
    });

    console.log(
        "\nThese are observed efforts, not confirmed maximum efforts."
    );
}


// Automatic performance estimation

function analyseAutomaticPerformance(results,now){
    console.log("\nCalculating automatic performance estimate...");

    const activityEvidence=results.map(result=>({
        activityId:result.activity.id,
        activityName:result.activity.name,
        startedAt:result.activity.started_at,
        efforts:result.efforts,
    }));

    const estimate=buildAutomaticEstimate(
        activityEvidence,
        calculateVdot,
        now
    );

    console.log("\nAutomatic performance estimate:");

    console.table({
        status:estimate.status,

        observed_vdot:
            Number.isFinite(estimate.observedVdot)
                ?estimate.observedVdot.toFixed(2)
                :"Unavailable",

        recent_activities:estimate.activitiesAnalysed,

        qualifying_activities:estimate.qualifyingActivities,

        independent_evidence:estimate.evidence.length,
    });

    console.log(`\n${estimate.message}`);

    if(estimate.evidence.length>0){
        console.log("\nSelected performance evidence:");

        console.table(
            estimate.evidence.map(evidence=>({
                activity:evidence.activityName,

                date:formatDate(
                    evidence.startedAt
                ),

                duration:`${evidence.durationSeconds/60} min`,

                distance:formatDistance(
                    evidence.distanceM
                ),

                pace:formatPace(
                    evidence.paceSecondsPerKm
                ),

                heart_rate:formatHeartRate(
                    evidence.averageHeartRate
                ),

                hr_coverage:formatCoverage(
                    evidence.heartRateCoverage
                ),

                performance_score:
                    Number.isFinite(evidence.performanceScore)
                        ?evidence.performanceScore.toFixed(2)
                        :"—",
            }))
        );
    }

    return estimate;
}


// Calculate observed-performance race equivalents

function printRaceEquivalents(estimate){
    console.log("\nObserved-performance race equivalents:");

    if(
        estimate.status!=="available" ||
        !Number.isFinite(estimate.observedVdot)
    ){
        console.log(
            "Insufficient recent performance evidence."
        );

        console.log(
            "No race equivalents have been generated."
        );

        return;
    }

    const equivalents=raceDistances.map(race=>{
        const duration=predictRaceTime(
            race.distanceM,
            estimate.observedVdot
        );

        const pace=Number.isFinite(duration)
            ?duration/(race.distanceM/1000)
            :null;

        return{
            distance:race.name,
            equivalent_time:formatDuration(duration),
            equivalent_pace:formatPace(pace),
        };
    });

    console.table(equivalents);

    console.log(
        "\nThese are theoretical observed-performance equivalents."
    );

    console.log(
        "They are not confirmed maximum-effort race predictions."
    );

    console.log(
        "Heart rate is retained as evidence but is not yet used to adjust training efforts."
    );

    console.log(
        "Endurance, race readiness and training consistency must still be considered."
    );
}


// Main audit

async function main(){
    console.log("Andra automatic performance analysis");
    console.log("Mode: READ ONLY\n");

    validateEnvironment();

    const now=new Date();

    const {supabase,user}=await authenticate();

    const activities=await retrieveActivities(
        supabase,
        user.id,
        now
    );

    console.log(
        `Retrieved ${activities.length} recent running activities.`
    );

    if(activities.length===0){
        console.log("\nNo recent running activities found.");
        console.log("No database records have been modified.");

        return;
    }

    const {samples,laps}=await retrieveActivityData(
        supabase,
        user.id,
        activities
    );

    console.log(
        `\nRetrieved ${samples.length} activity samples.`
    );

    console.log(
        `Retrieved ${laps.length} activity laps.`
    );

    printMeasurementCoverage(activities);

    printClassifications(activities,laps);

    const activityResults=analyseActivities(
        activities,
        samples,
        laps
    );

    printActivityAnalysis(activityResults);

    printBestEfforts(activityResults);

    printExtractionSummary(
        activityResults,
        samples,
        laps
    );

    const estimate=analyseAutomaticPerformance(
        activityResults,
        now
    );

    printRaceEquivalents(estimate);

    console.log(
        "\nNo database records have been modified."
    );

    console.log(
        "\nAutomatic performance analysis complete!"
    );
}


// Execute audit

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});