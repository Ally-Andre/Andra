import{ Decoder,Stream } from "@garmin/fitsdk";
import{ unzipSync } from "fflate";
import{ normaliseActivity } from "./garmin-normaliser.mjs";

const baseUrl="https://personal.connectapi.garmin.com";

const apiKey=process.env.GARMIN_PERSONAL_API_KEY;


// Garmin authentication

async function getAccessToken(){
    if(!apiKey){
        throw new Error("GARMIN_PERSONAL_API_KEY is missing.");
    }

    const response=await fetch(
        `${baseUrl}/personalapitoken-service/personal-api/personal-api-key/token`,
        {
            method:"POST",
            headers:{
                Authorization:`ApiKey ${apiKey}`,
                Accept:"*/*",
            },
            signal:AbortSignal.timeout(20000),
        }
    );

    if(!response.ok){
        throw new Error(
            `Authentication failed: HTTP ${response.status}`
        );
    }

    const token=(await response.text()).trim();

    if(!token){
        throw new Error("No access token received.");
    }

    return token;
}


// Standard Garmin requests

async function garminGet(path,token){
    const response=await fetch(
        `${baseUrl}${path}`,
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


// Download the original activity file

async function downloadActivityFile(activityId,token){
    if(!/^[1-9]\d*$/.test(String(activityId))){
        throw new Error("Invalid activity ID.");
    }

    const acceptTypes=[
        "application/zip, application/x-zip-compressed, application/octet-stream",
        "*/*",
    ];

    for(const acceptType of acceptTypes){
        console.log(`Trying content type: ${acceptType}`);

        const response=await fetch(
            `${baseUrl}/download-service/files/activity/${activityId}`,
            {
                method:"GET",
                headers:{
                    Authorization:`Bearer ${token}`,
                    Accept:acceptType,
                },
                signal:AbortSignal.timeout(30000),
            }
        );

        console.log(`Download response: HTTP ${response.status}`);

        if(response.status===406){
            console.log(
                "Content type rejected. Trying alternative..."
            );

            await response.body?.cancel();

            continue;
        }

        if(!response.ok){
            throw new Error(
                `Activity download failed: HTTP ${response.status}`
            );
        }

        const contentType=response.headers.get("content-type");

        console.log(`Received content type: ${contentType}`);

        const data=new Uint8Array(
            await response.arrayBuffer()
        );

        if(data.length===0){
            throw new Error("Downloaded activity file is empty.");
        }

        return data;
    }

    throw new Error(
        "Garmin rejected both download content types with HTTP 406."
    );
}


// Identify the downloaded file

function isFitFile(data){
    return (
        data.length>=12 &&
        data[8]===0x2E &&
        data[9]===0x46 &&
        data[10]===0x49 &&
        data[11]===0x54
    );
}

function isZipFile(data){
    return (
        data.length>=4 &&
        data[0]===0x50 &&
        data[1]===0x4B
    );
}


// Extract FIT data

function extractFitFile(data){
    if(isFitFile(data)){
        console.log("Garmin returned a direct FIT file.");

        return data;
    }

    if(!isZipFile(data)){
        throw new Error(
            "Garmin response is neither a ZIP archive nor a FIT file."
        );
    }

    console.log("Garmin returned a ZIP archive.");

    const files=unzipSync(data,{
        filter:file=>file.name.toLowerCase().endsWith(".fit"),
    });

    const fitFiles=Object.entries(files);

    if(fitFiles.length===0){
        throw new Error("No FIT file found in archive.");
    }

    console.log(`Found ${fitFiles.length} FIT file(s).`);

    if(fitFiles.length>1){
        throw new Error(
            "Multiple FIT files found. Activity selection is required."
        );
    }

    const [,fitData]=fitFiles[0];

    if(!isFitFile(fitData)){
        throw new Error("Extracted file is not a valid FIT file.");
    }

    return fitData;
}


// Decode FIT data

async function inspectActivityFile(activityId,token){
    console.log("\nDownloading original activity file...");

    const data=await downloadActivityFile(
        activityId,
        token
    );

    console.log(`Downloaded ${data.length} bytes.`);

    const fitData=extractFitFile(data);

    console.log(`FIT file size: ${fitData.length} bytes.`);

    const stream=Stream.fromByteArray(
        Array.from(fitData)
    );

    const decoder=new Decoder(stream);

    if(!decoder.checkIntegrity()){
        throw new Error("FIT file integrity check failed.");
    }

    console.log("FIT file integrity verified.");

    const {messages,errors}=decoder.read();

    if(errors.length>0){
        throw new Error(
            `FIT decoder reported ${errors.length} errors.`
        );
    }

    console.log("\nFIT file decoded successfully!");

    console.log("\nAvailable FIT messages:");

    for(const [name,records] of Object.entries(messages)){
        if(!Array.isArray(records)){
            continue;
        }

        console.log(`${name}: ${records.length} records`);
    }

    return messages;
}


// Format pace for terminal output

function formatPace(speed){
    if(
        typeof speed!=="number" ||
        !Number.isFinite(speed) ||
        speed<=0
    ){
        return "Unavailable";
    }

    const seconds=Math.round(1000/speed);

    const minutes=Math.floor(seconds/60);

    const remainingSeconds=seconds%60;

    return `${minutes}:${String(remainingSeconds).padStart(2,"0")}/km`;
}


// Format duration for terminal output

function formatDuration(seconds){
    if(
        typeof seconds!=="number" ||
        !Number.isFinite(seconds) ||
        seconds<0
    ){
        return "Unavailable";
    }

    const totalSeconds=Math.round(seconds);

    const hours=Math.floor(totalSeconds/3600);

    const minutes=Math.floor(
        (totalSeconds%3600)/60
    );

    const remainingSeconds=totalSeconds%60;

    return [
        hours,
        minutes,
        remainingSeconds,
    ].map(
        value=>String(value).padStart(2,"0")
    ).join(":");
}


// Validate normalised activity

function validateActivity(normalised){
    if(!normalised.activity.source_activity_id){
        throw new Error("Normalised activity ID is missing.");
    }

    if(!normalised.activity.started_at){
        throw new Error("Normalised activity start time is missing.");
    }

    if(
        normalised.activity.distance_m===null ||
        normalised.activity.distance_m<0
    ){
        throw new Error("Invalid normalised activity distance.");
    }

    if(normalised.samples.length===0){
        throw new Error("No activity samples were produced.");
    }

    let previousTimestamp=-1;

    for(const sample of normalised.samples){
        if(
            !Number.isInteger(sample.elapsed_milliseconds) ||
            sample.elapsed_milliseconds<0
        ){
            throw new Error("Invalid sample timestamp.");
        }

        if(sample.elapsed_milliseconds<previousTimestamp){
            throw new Error("Activity samples are out of order.");
        }

        previousTimestamp=sample.elapsed_milliseconds;

        if(
            sample.latitude!==null &&
            Math.abs(sample.latitude)>90
        ){
            throw new Error("Invalid sample latitude.");
        }

        if(
            sample.longitude!==null &&
            Math.abs(sample.longitude)>180
        ){
            throw new Error("Invalid sample longitude.");
        }
    }

    console.log("\nNormalised activity validation passed.");
}


// Display activity summary

function displayActivitySummary(activity){
    console.log("\nNormalised activity summary:");

    console.table({
        source:activity.source,

        sport:activity.sport,

        distance:activity.distance_m===null
            ?"Unavailable"
            :`${(activity.distance_m/1000).toFixed(2)} km`,

        duration:formatDuration(
            activity.timer_time_seconds
        ),

        elapsed_time:formatDuration(
            activity.elapsed_time_seconds
        ),

        moving_time:formatDuration(
            activity.moving_time_seconds
        ),

        average_pace:formatPace(
            activity.average_speed_mps
        ),

        average_heart_rate:
            activity.average_heart_rate_bpm??"Unavailable",

        max_heart_rate:
            activity.max_heart_rate_bpm??"Unavailable",

        average_cadence:
            activity.average_cadence_spm??"Unavailable",

        elevation_gain:
            activity.elevation_gain_m??"Unavailable",

        calories:
            activity.calories??"Unavailable",
    });
}


// Display individual laps

function displayLaps(laps){
    console.log("\nIndividual activity laps:");

    if(laps.length===0){
        console.log("No lap data available.");

        return;
    }

    console.table(
        laps.map(lap=>({
            lap:lap.lap_number,

            distance:lap.distance_m===null
                ?"Unavailable"
                :`${(lap.distance_m/1000).toFixed(2)} km`,

            duration:formatDuration(
                lap.timer_time_seconds
            ),

            pace:formatPace(
                lap.average_speed_mps
            ),

            heart_rate:
                lap.average_heart_rate_bpm??"-",

            cadence:
                lap.average_cadence_spm??"-",
        }))
    );
}


// Display sample coverage

function displaySampleCoverage(samples){
    console.log("\nAvailable activity sample measurements:");

    if(samples.length===0){
        console.log("No activity samples available.");

        return;
    }

    const fields=new Set(
        samples.flatMap(sample=>Object.keys(sample))
    );

    const coverage=[...fields].map(field=>{
        const available=samples.filter(
            sample=>sample[field]!==null &&
                    sample[field]!==undefined
        ).length;

        return {
            field,
            available,
            total:samples.length,
            coverage:`${(
                available/samples.length*100
            ).toFixed(1)}%`,
        };
    });

    console.table(coverage);
}


// Main Garmin test

async function main(){
    console.log("Connecting to Garmin...");

    const token=await getAccessToken();

    console.log("Garmin authentication successful!");


    // Retrieve recent running activities

    const activities=await garminGet(
        "/activitylist-service/activities/search/activities?start=0&limit=5&activityType=running",
        token
    );

    if(!Array.isArray(activities)){
        console.log("\nActivity response structure:");

        console.log(
            activities===null
                ?"No activities returned."
                :Object.keys(activities)
        );

        return;
    }

    console.log(`Retrieved ${activities.length} activities.`);

    if(activities.length===0){
        console.log("No running activities found.");

        return;
    }


    // Select the latest running activity

    const latestActivity=activities[0];

    if(!latestActivity.activityId){
        throw new Error("Activity ID is missing.");
    }

    console.log("\nLatest running activity selected.");


    // Retrieve detailed activity information

    const details=await garminGet(
        `/activity-service/activity/${latestActivity.activityId}`,
        token
    );

    if(details?.summaryDTO){
        console.log("Detailed activity summary retrieved.");
    }


    // Download and decode the original FIT file

    const messages=await inspectActivityFile(
        latestActivity.activityId,
        token
    );


    // Normalise Garmin data into Andra's database format

    console.log("\nNormalising Garmin activity data...");

    const normalised=normaliseActivity(
        latestActivity,
        messages
    );

    console.log("Normalisation successful!");


    // Validate the database records

    validateActivity(normalised);


    // Display prepared database records

    console.log("\nDatabase records prepared:");

    console.table({
        activities:1,
        activity_laps:normalised.laps.length,
        activity_samples:normalised.samples.length,
    });


    // Inspect normalised data

    displayActivitySummary(
        normalised.activity
    );

    displayLaps(
        normalised.laps
    );

    displaySampleCoverage(
        normalised.samples
    );


    // Complete the dry run

    console.log("\nNo records have been written to Supabase.");

    console.log("Garmin API test complete!");
}


// Execute test

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});