import{ Decoder,Stream } from "@garmin/fitsdk";
import{ unzipSync } from "fflate";
import{ createClient } from "@supabase/supabase-js";
import{ normaliseActivity } from "./garmin-normaliser.mjs";

import{
    extractGarminPerformance,
    mergeGarminPerformance,
} from "./garmin-metadata.mjs";

const garminBaseUrl="https://personal.connectapi.garmin.com";

const garminApiKey=process.env.GARMIN_PERSONAL_API_KEY;

const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;

const password=process.env.ANDRA_LOGIN_PASSWORD;

const commit=process.argv.includes("--commit");

const refreshMetadata=process.argv.includes(
    "--refresh-metadata"
);

const limitArgument=process.argv.find(
    argument=>argument.startsWith("--limit=")
);

const activityLimit=limitArgument
    ?Number(limitArgument.split("=")[1])
    :5;


// Validate environment

function validateEnvironment(){
    const variables={
        GARMIN_PERSONAL_API_KEY:garminApiKey,
        NEXT_PUBLIC_SUPABASE_URL:supabaseUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:supabaseKey,
        ANDRA_LOGIN_EMAIL:email,
        ANDRA_LOGIN_PASSWORD:password,
    };

    for(const [name,value] of Object.entries(variables)){
        if(!value){
            throw new Error(`${name} is missing.`);
        }
    }

    if(
        !Number.isInteger(activityLimit) ||
        activityLimit<1 ||
        activityLimit>100
    ){
        throw new Error(
            "Activity limit must be between 1 and 100."
        );
    }
}


// Supabase client

function createSupabaseClient(){
    return createClient(
        supabaseUrl,
        supabaseKey,
        {
            auth:{
                autoRefreshToken:false,
                persistSession:false,
                detectSessionInUrl:false,
            },
        }
    );
}


// Authenticate athlete

async function authenticateAthlete(supabase){
    console.log("Authenticating Andra athlete...");

    const {data,error}=await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if(error){
        throw new Error(
            `Supabase authentication failed: ${error.message}`
        );
    }

    if(!data.user || !data.session){
        throw new Error("Invalid Supabase session.");
    }

    console.log("Supabase authentication successful.");

    return data.user;
}


// Garmin authentication

async function getGarminAccessToken(){
    console.log("\nConnecting to Garmin...");

    const response=await fetch(
        `${garminBaseUrl}/personalapitoken-service/personal-api/personal-api-key/token`,
        {
            method:"POST",
            headers:{
                Authorization:`ApiKey ${garminApiKey}`,
                Accept:"*/*",
            },
            signal:AbortSignal.timeout(20000),
        }
    );

    if(!response.ok){
        throw new Error(
            `Garmin authentication failed: HTTP ${response.status}`
        );
    }

    const token=(await response.text()).trim();

    if(!token){
        throw new Error("No Garmin access token received.");
    }

    console.log("Garmin authentication successful.");

    return token;
}


// Garmin requests

async function garminGet(path,token){
    const response=await fetch(
        `${garminBaseUrl}${path}`,
        {
            headers:{
                Authorization:`Bearer ${token}`,
                Accept:"application/json",
            },
            signal:AbortSignal.timeout(20000),
        }
    );

    if(response.status===204){
        return null;
    }

    if(!response.ok){
        throw new Error(
            `Garmin request failed: HTTP ${response.status}`
        );
    }

    return response.json();
}


// Retrieve running activity history

async function getActivities(token,limit){
    const activities=new Map();

    const pageSize=5;

    let start=0;

    console.log("\nRetrieving Garmin running history...");

    while(activities.size<limit){
        const remaining=limit-activities.size;

        const requestLimit=Math.min(
            pageSize,
            remaining
        );

        const page=await garminGet(
            `/activitylist-service/activities/search/activities?start=${start}&limit=${requestLimit}&activityType=running`,
            token
        );

        if(page===null){
            break;
        }

        if(!Array.isArray(page)){
            throw new Error("Unexpected activity response.");
        }

        if(page.length===0){
            break;
        }

        const previousCount=activities.size;

        for(const activity of page){
            const activityId=String(activity.activityId);

            if(!/^[1-9]\d*$/.test(activityId)){
                continue;
            }

            activities.set(activityId,activity);
        }

        console.log(
            `Retrieved ${activities.size} activities.`
        );

        if(activities.size===previousCount){
            console.log("No additional activities returned.");

            break;
        }

        start+=page.length;

        if(page.length<requestLimit){
            break;
        }
    }

    return [...activities.values()].slice(0,limit);
}


// Retrieve previously imported activity IDs

async function getExistingActivities(
    supabase,
    userId,
    activities
){
    if(activities.length===0){
        return new Set();
    }

    const activityIds=activities.map(
        activity=>String(activity.activityId)
    );

    const {data,error}=await supabase
        .from("activities")
        .select("source_activity_id")
        .eq("user_id",userId)
        .eq("source","garmin")
        .in("source_activity_id",activityIds);

    if(error){
        throw new Error(
            `Existing activity lookup failed: ${error.message}`
        );
    }

    return new Set(
        data.map(activity=>activity.source_activity_id)
    );
}


// Download original activity

async function downloadActivityFile(activityId,token){
    const acceptTypes=[
        "application/zip, application/x-zip-compressed, application/octet-stream",
        "*/*",
    ];

    for(const acceptType of acceptTypes){
        const response=await fetch(
            `${garminBaseUrl}/download-service/files/activity/${activityId}`,
            {
                headers:{
                    Authorization:`Bearer ${token}`,
                    Accept:acceptType,
                },
                signal:AbortSignal.timeout(30000),
            }
        );

        if(response.status===406){
            await response.body?.cancel();

            continue;
        }

        if(!response.ok){
            throw new Error(
                `Activity download failed: HTTP ${response.status}`
            );
        }

        const data=new Uint8Array(
            await response.arrayBuffer()
        );

        if(data.length===0){
            throw new Error("Empty activity file.");
        }

        return data;
    }

    throw new Error("Activity download content type rejected.");
}


// Identify FIT file

function isFitFile(data){
    return (
        data.length>=12 &&
        data[8]===0x2E &&
        data[9]===0x46 &&
        data[10]===0x49 &&
        data[11]===0x54
    );
}


// Extract FIT file

function extractFitFile(data){
    if(isFitFile(data)){
        return data;
    }

    if(
        data.length<4 ||
        data[0]!==0x50 ||
        data[1]!==0x4B
    ){
        throw new Error("Invalid FIT or ZIP file.");
    }

    const files=unzipSync(data,{
        filter:file=>file.name.toLowerCase().endsWith(".fit"),
    });

    const fitFiles=Object.values(files);

    if(fitFiles.length!==1){
        throw new Error("Expected exactly one FIT file.");
    }

    if(!isFitFile(fitFiles[0])){
        throw new Error("Invalid extracted FIT file.");
    }

    return fitFiles[0];
}


// Decode FIT file

function decodeFitFile(data){
    const fitData=extractFitFile(data);

    const stream=Stream.fromByteArray(
        Array.from(fitData)
    );

    const decoder=new Decoder(stream);

    if(!decoder.checkIntegrity()){
        throw new Error("FIT file integrity check failed.");
    }

    const {messages,errors}=decoder.read();

    if(errors.length>0){
        throw new Error(
            `FIT decoder reported ${errors.length} errors.`
        );
    }

    return messages;
}


// Validate normalised records

function validateNormalisedActivity(normalised){
    const {activity,samples}=normalised;

    if(
        activity.distance_m===null ||
        !Number.isFinite(activity.distance_m) ||
        activity.distance_m<0
    ){
        throw new Error("Invalid activity distance.");
    }

    if(samples.length===0){
        throw new Error("No activity samples available.");
    }

    let previousTimestamp=-1;

    for(const sample of samples){
        if(
            !Number.isInteger(sample.elapsed_milliseconds) ||
            sample.elapsed_milliseconds<0 ||
            sample.elapsed_milliseconds<previousTimestamp
        ){
            throw new Error("Invalid sample timestamp.");
        }

        previousTimestamp=sample.elapsed_milliseconds;
    }
}


// Import activity

async function importActivity(supabase,normalised){
    const {data,error}=await supabase.rpc(
        "import_garmin_activity",
        {
            p_activity:normalised.activity,
            p_laps:normalised.laps,
            p_samples:normalised.samples,
        }
    );

    if(error){
        throw new Error(
            `Database import failed: ${error.message}`
        );
    }

    if(
        !data?.activity_id ||
        !["imported","already_imported"].includes(data.status)
    ){
        throw new Error("Invalid database import result.");
    }

    if(data.status==="imported"){
        if(
            data.laps_imported!==normalised.laps.length ||
            data.samples_imported!==normalised.samples.length
        ){
            throw new Error("Imported record count mismatch.");
        }
    }

    return data;
}


// Refresh existing activity metadata

async function refreshActivityMetadata(
    supabase,
    userId,
    activity,
    token
){
    const activityId=String(activity.activityId);

    if(!/^[1-9][0-9]*$/.test(activityId)){
        throw new Error("Invalid activity ID.");
    }

    const {data:existing,error:readError}=await supabase
        .from("activities")
        .select("id,source_metadata")
        .eq("user_id",userId)
        .eq("source","garmin")
        .eq("source_activity_id",activityId)
        .maybeSingle();

    if(readError){
        throw new Error(
            `Metadata lookup failed: ${readError.message}`
        );
    }

    if(!existing){
        throw new Error("Existing activity not found.");
    }

    const file=await downloadActivityFile(
        activityId,
        token
    );

    const messages=decodeFitFile(file);

    const performance=extractGarminPerformance(
        activity,
        messages
    );

    console.log(
        "Garmin VO2 max:",
        performance.garmin_vo2_max??"Unavailable"
    );

    console.log(
        "Zone durations:",
        performance.garmin_hr_zone_seconds??"Unavailable"
    );

    console.log(
        "FIT zone records:",
        performance.fit_hr_zone_records?.length??0
    );

    if(Object.keys(performance).length===0){
        console.log("No additional metadata available.");

        return "skipped";
    }

    const metadata=mergeGarminPerformance(
        existing.source_metadata,
        performance
    );

    if(!commit){
        console.log("Metadata prepared for update.");

        return "prepared";
    }

    const {error:updateError}=await supabase
        .from("activities")
        .update({
            source_metadata:metadata,
        })
        .eq("id",existing.id)
        .eq("user_id",userId)
        .eq("source","garmin")
        .eq("source_activity_id",activityId)
        .select("id")
        .single();

    if(updateError){
        throw new Error(
            `Metadata update failed: ${updateError.message}`
        );
    }

    console.log("Activity metadata updated.");

    return "updated";
}


// Process individual activity

async function processActivity(supabase,activity,token){
    const data=await downloadActivityFile(
        activity.activityId,
        token
    );

    const messages=decodeFitFile(data);

    const normalised=normaliseActivity(
        activity,
        messages
    );

    validateNormalisedActivity(normalised);

    console.log(
        `Distance: ${(normalised.activity.distance_m/1000).toFixed(2)} km`
    );

    console.log(
        `Laps: ${normalised.laps.length}`
    );

    console.log(
        `Samples: ${normalised.samples.length}`
    );

    if(!commit){
        return {
            status:"prepared",
            laps_imported:0,
            samples_imported:0,
            laps_prepared:normalised.laps.length,
            samples_prepared:normalised.samples.length,
        };
    }

    return importActivity(
        supabase,
        normalised
    );
}


// Display database totals

async function displayDatabaseTotals(supabase,userId){
    const tables=[
        "activities",
        "activity_laps",
        "activity_samples",
    ];

    const results=[];

    for(const table of tables){
        const {count,error}=await supabase
            .from(table)
            .select("*",{
                count:"exact",
                head:true,
            })
            .eq("user_id",userId);

        if(error){
            throw new Error(
                `Database verification failed: ${error.message}`
            );
        }

        results.push({
            table,
            records:count,
        });
    }

    console.log("\nTotal athlete database records:");

    console.table(results);
}


// Main synchronisation

async function main(){
    validateEnvironment();

    console.log("Andra Garmin synchronisation");

    console.log(
        refreshMetadata
            ?commit
                ?"Mode: METADATA UPDATE"
                :"Mode: METADATA DRY RUN"
            :commit
                ?"Mode: DATABASE IMPORT"
                :"Mode: DRY RUN"
    );

    console.log(`Activity limit: ${activityLimit}\n`);

    const supabase=createSupabaseClient();

    const user=await authenticateAthlete(supabase);

    try{
        const token=await getGarminAccessToken();

        const activities=await getActivities(
            token,
            activityLimit
        );

        console.log(
            `\nFound ${activities.length} running activities.`
        );

        const existing=await getExistingActivities(
            supabase,
            user.id,
            activities
        );

        const stats={
            retrieved:activities.length,
            prepared:0,
            imported:0,
            skipped:0,
            failed:0,
            not_processed:0,
            laps_prepared:0,
            samples_prepared:0,
            laps_imported:0,
            samples_imported:0,
            metadata_prepared:0,
            metadata_updated:0,
        };

        for(const [index,activity] of activities.entries()){
            const activityId=String(activity.activityId);

            console.log(
                `\nActivity ${index+1}/${activities.length}`
            );

            console.log(
                activity.activityName??"Running activity"
            );


            // Skip existing activities before download

            if(refreshMetadata&&!existing.has(activityId)){
                console.log(
                    "Not yet imported. Skipping metadata refresh."
                );

                stats.skipped++;

                continue;
            }

            if(existing.has(activityId)&&!refreshMetadata){
                console.log(
                    "Already imported. Skipping FIT download."
                );

                stats.skipped++;

                continue;
            }


            // Process new activity

            try{
                if(refreshMetadata){
                    const result=await refreshActivityMetadata(
                        supabase,
                        user.id,
                        activity,
                        token
                    );

                    if(result==="updated"){
                        stats.metadata_updated++;
                    }else if(result==="prepared"){
                        stats.metadata_prepared++;
                    }else{
                        stats.skipped++;
                    }

                    continue;
                }

                const result=await processActivity(
                    supabase,
                    activity,
                    token
                );

                if(result.status==="imported"){
                    stats.imported++;

                    stats.laps_imported+=result.laps_imported;

                    stats.samples_imported+=result.samples_imported;

                    console.log("Import successful.");

                }else if(result.status==="already_imported"){
                    stats.skipped++;

                    console.log("Duplicate activity skipped.");

                }else if(result.status==="prepared"){
                    stats.prepared++;

                    stats.laps_prepared+=result.laps_prepared;

                    stats.samples_prepared+=result.samples_prepared;

                    console.log("Activity prepared for import.");
                }

            }catch(error){
                stats.failed++;

                console.error(
                    `Activity failed: ${error.message}`
                );

                if(/HTTP 429|HTTP 401|HTTP 403/.test(error.message)){
                    console.error(
                        "Garmin access restricted. Stopping synchronisation."
                    );

                    stats.not_processed=activities.length-index-1;

                    break;
                }
            }
        }


        // Display synchronisation results

        console.log("\nSynchronisation summary:");

        console.table(stats);

        if(commit){
            await displayDatabaseTotals(
                supabase,
                user.id
            );
        }
        else{
            console.log("\nNo database records were modified.");
        }

        if(stats.failed>0){
            process.exitCode=1;

            console.log(
                "\nSynchronisation completed with errors."
            );
        }
        else{
            console.log("\nGarmin synchronisation complete!");
        }

    }finally{
        await supabase.auth.signOut({
            scope:"local",
        });
    }
}


// Execute synchronisation

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});