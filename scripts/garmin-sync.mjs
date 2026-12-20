import{ Decoder,Stream } from "@garmin/fitsdk";
import{ unzipSync } from "fflate";
import{ createClient } from "@supabase/supabase-js";
import{ normaliseActivity } from "./garmin-normaliser.mjs";

const garminBaseUrl="https://personal.connectapi.garmin.com";

const garminApiKey=process.env.GARMIN_PERSONAL_API_KEY;

const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;

const password=process.env.ANDRA_LOGIN_PASSWORD;

const commit=process.argv.includes("--commit");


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


// Authenticate Andra athlete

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
        throw new Error("Invalid authenticated session.");
    }

    console.log("Supabase authentication successful.");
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


// Retrieve latest running activity

async function getLatestActivity(token){
    const activities=await garminGet(
        "/activitylist-service/activities/search/activities?start=0&limit=5&activityType=running",
        token
    );

    if(!Array.isArray(activities) || activities.length===0){
        throw new Error("No running activities found.");
    }

    const activity=activities[0];

    if(!/^[1-9]\d*$/.test(String(activity.activityId))){
        throw new Error("Invalid Garmin activity ID.");
    }

    console.log("\nLatest activity retrieved.");

    return activity;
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


// Identify FIT files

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


// Decode original FIT file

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

    console.log("FIT file decoded successfully.");

    return messages;
}


// Validate normalised records

function validateNormalisedActivity(normalised){
    const {activity,laps,samples}=normalised;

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

    console.log("Activity validation passed.");

    console.table({
        activities:1,
        laps:laps.length,
        samples:samples.length,
    });
}


// Import activity into Supabase

async function importActivity(supabase,normalised){
    console.log("\nImporting activity into Supabase...");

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

    if(!data?.activity_id){
        throw new Error("Invalid database import result.");
    }

    console.log("\nImport result:");

    console.table(data);

    if(data.status==="already_imported"){
        console.log("Activity already exists. Duplicate skipped.");
    }
    else if(data.status==="imported"){
        console.log("Activity imported successfully!");
    }

    return data;
}


// Verify database records

async function verifyImportedActivity(supabase,activityId){
    console.log("\nVerifying imported records...");

    const results=[];

    const tables=[
        {
            name:"activities",
            column:"id",
        },
        {
            name:"activity_laps",
            column:"activity_id",
        },
        {
            name:"activity_samples",
            column:"activity_id",
        },
    ];

    for(const table of tables){
        const {count,error}=await supabase
            .from(table.name)
            .select("*",{
                count:"exact",
                head:true,
            })
            .eq(table.column,activityId);

        if(error){
            throw new Error(
                `Verification failed: ${error.message}`
            );
        }

        results.push({
            table:table.name,
            records:count,
        });
    }

    console.table(results);

    return results;
}


// Main synchronisation

async function main(){
    validateEnvironment();

    console.log("Andra Garmin synchronisation");
    console.log(
        commit?"Mode: DATABASE IMPORT":"Mode: DRY RUN"
    );

    const supabase=createSupabaseClient();

    await authenticateAthlete(supabase);

    try{
        const token=await getGarminAccessToken();

        const activity=await getLatestActivity(token);

        console.log("\nDownloading original activity...");

        const activityFile=await downloadActivityFile(
            activity.activityId,
            token
        );

        const messages=decodeFitFile(activityFile);

        const normalised=normaliseActivity(
            activity,
            messages
        );

        console.log("\nActivity normalised successfully.");

        validateNormalisedActivity(normalised);


        // Dry run by default

        if(!commit){
            console.log("\nDry run completed successfully.");

            console.log("No database records were modified.");

            console.log("Run with --commit to import.");

            return;
        }


        // Perform atomic database import

        const result=await importActivity(
            supabase,
            normalised
        );

        const verification=await verifyImportedActivity(
            supabase,
            result.activity_id
        );

        const counts=Object.fromEntries(
            verification.map(
                row=>[row.table,row.records]
            )
        );

        if(
            counts.activities!==1 ||
            counts.activity_laps!==normalised.laps.length ||
            counts.activity_samples!==normalised.samples.length
        ){
            throw new Error(
                "Stored record counts do not match the latest Garmin data."
            );
        }

        console.log("\nGarmin synchronisation complete!");
    }
    finally{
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