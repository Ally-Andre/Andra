import{ createClient } from "@supabase/supabase-js";

import{
    analyseActivityIntensity,
} from "../frontend/src/lib/training/intensity.ts";

import{
    extractSustainedEfforts,
} from "../frontend/src/lib/training/efforts.ts";

import{
    buildAutomaticEstimate,
} from "../frontend/src/lib/training/estimation.ts";

import{
    calculateVdot,
} from "../frontend/src/lib/training/fitness.ts";

import{
    calibrateEffort,
    buildEffortCalibration,
    scanCalibrationWindows,
} from "../frontend/src/lib/training/calibration.ts";


const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey=
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;
const password=process.env.ANDRA_LOGIN_PASSWORD;

const pageSize=500;
const batchSize=15;

const effortDurations=[
    600,
    1200,
    1800,
];


// Formatting helpers

function formatDate(value){
    return new Intl.DateTimeFormat("en-GB",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}

function formatPace(value){
    if(!Number.isFinite(value)||value<=0){
        return "—";
    }

    const seconds=Math.round(value);

    return `${Math.floor(seconds/60)}:${String(
        seconds%60
    ).padStart(2,"0")}/km`;
}

function formatPercentage(value){
    return Number.isFinite(value)
        ?`${(value*100).toFixed(1)}%`
        :"—";
}

function formatNumber(value){
    return Number.isFinite(value)
        ?value.toFixed(2)
        :"—";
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

async function retrieveActivities(
    supabase,
    userId,
    now
){
    const startDate=new Date(
        now.getTime()-28*24*60*60*1000
    );

    return fetchAllRows(
        ()=>supabase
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
    );
}


// Retrieve activity samples

async function retrieveSamples(
    supabase,
    userId,
    activities
){
    const groups=new Map();

    const ids=activities.map(
        activity=>activity.id
    );

    for(
        let offset=0;
        offset<ids.length;
        offset+=batchSize
    ){
        const batch=ids.slice(
            offset,
            offset+batchSize
        );

        const samples=await fetchAllRows(
            ()=>supabase
                .from("activity_samples")
                .select(`
                    activity_id,
                    sample_index,
                    elapsed_milliseconds,
                    distance_m,
                    heart_rate_bpm,
                    altitude_m
                `)
                .eq("user_id",userId)
                .in("activity_id",batch)
                .order("activity_id",{ascending:true})
                .order("sample_index",{ascending:true})
        );

        for(const sample of samples){
            const existing=groups.get(
                sample.activity_id
            )??[];

            existing.push(sample);

            groups.set(
                sample.activity_id,
                existing
            );
        }
    }

    return groups;
}


// Build calibration inputs

function buildCalibrationInputs(
    activities,
    samples
){
    return activities.map(activity=>{
        const intensity=
            analyseActivityIntensity(activity);

        const records=samples.get(
            activity.id
        )??[];

        const efforts=extractSustainedEfforts(
            records,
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

            samples:records,

            efforts,
        };
    });
}


// Inspect every candidate sustained effort

function printCandidateEfforts(inputs){
    const rows=[];

    for(const input of inputs){
        for(const effort of input.efforts){
            const calibrated=calibrateEffort(
                input,
                effort
            );

            rows.push({
                date:formatDate(input.startedAt),

                duration:
                    `${effort.durationSeconds/60} min`,

                pace:formatPace(
                    effort.paceSecondsPerKm
                ),

                average_hr:
                    Number.isFinite(
                        effort.averageHeartRate
                    )
                        ?Math.round(
                            effort.averageHeartRate
                        )
                        :"—",

                hr_coverage:formatPercentage(
                    effort.heartRateCoverage
                ),

                calibration:
                    calibrated
                        ?"Accepted"
                        :"Rejected",

                capacity:formatNumber(
                    calibrated?.estimatedCapacity
                ),
            });
        }
    }

    console.log("\nCandidate sustained efforts:");

    console.table(rows);
}


// Main calibration audit

async function main(){
    console.log("Andra effort calibration analysis");
    console.log("Mode: READ ONLY\n");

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
        console.log("No recent running activities.");

        return;
    }

    const samples=await retrieveSamples(
        supabase,
        user.id,
        activities
    );

    const sampleCount=[...samples.values()].reduce(
        (total,records)=>total+records.length,
        0
    );

    console.log(
        `Retrieved ${sampleCount} activity samples.`
    );

    const inputs=buildCalibrationInputs(
        activities,
        samples
    );

    printCandidateEfforts(inputs);

    console.log("\\nFull activity calibration window search:");

    console.table(
        inputs.map(input=>{
            const search=scanCalibrationWindows(
                input
            );

            return{
                date:formatDate(input.startedAt),

                windows_tested:
                    search.windowsTested,

                accepted_windows:
                    search.acceptedWindows,

                best_duration:search.bestEffort
                    ?`${search.bestEffort.durationSeconds/60} min`
                    :"—",

                best_pace:formatPace(
                    search.bestEffort?.paceSecondsPerKm
                ),

                capacity:formatNumber(
                    search.bestEffort?.estimatedCapacity
                ),
            };
        })
    );


    // Existing observed performance model

    const observed=buildAutomaticEstimate(
        inputs,
        calculateVdot,
        now
    );


    // New effort-adjusted calibration model

    const calibrated=buildEffortCalibration(
        inputs,
        now
    );

    console.log("\nEffort calibration result:");

    console.table({
        status:calibrated.status,

        estimated_capacity:formatNumber(
            calibrated.estimatedCapacity
        ),

        activities_analysed:
            calibrated.activitiesAnalysed,

        qualifying_activities:
            calibrated.qualifyingActivities,
    });

    console.log("\nSelected calibration evidence:");

    console.table(
        calibrated.evidence.map(effort=>({
            date:formatDate(effort.startedAt),

            duration:
                `${effort.durationSeconds/60} min`,

            pace:formatPace(
                effort.paceSecondsPerKm
            ),

            average_hr:Math.round(
                effort.averageHeartRate
            ),

            hr_reserve:formatPercentage(
                effort.heartRateReserveFraction
            ),

            hr_variation:
                effort.heartRateVariation.toFixed(1),

            speed_variation:formatPercentage(
                effort.speedVariation
            ),

            capacity:formatNumber(
                effort.estimatedCapacity
            ),
        }))
    );


    // Independent Garmin fitness estimates

    console.log("\nGarmin fitness comparison:");

    console.table(
        inputs.map(input=>({
            date:formatDate(input.startedAt),

            garmin_vo2_max:
                input.garminVo2Max??"—",

            recorded_max_hr:
                input.recordedMaxHeartRate??"—",

            recorded_resting_hr:
                input.recordedRestingHeartRate??"—",
        }))
    );


    // Compare models without conflating measurements

    console.log("\nPerformance model comparison:");

    console.table({
        observed_vdot:formatNumber(
            observed.observedVdot
        ),

        experimental_capacity:formatNumber(
            calibrated.estimatedCapacity
        ),

        latest_garmin_vo2_max:
            inputs[0]?.garminVo2Max??"—",
    });

    if(calibrated.status!=="available"){
        console.log(
            "\nInsufficient independent stable efforts for calibration."
        );
    }

    console.log(
        "\nThe three measurements are not interchangeable."
    );

    console.log(
        "Existing race equivalents have not been changed."
    );

    console.log(
        "No database records have been modified."
    );

    console.log(
        "\nEffort calibration analysis complete!"
    );
}


// Execute audit

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});