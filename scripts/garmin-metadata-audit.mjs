import{ Decoder,Stream } from "@garmin/fitsdk";
import{ unzipSync } from "fflate";

const baseUrl="https://personal.connectapi.garmin.com";

const apiKey=process.env.GARMIN_PERSONAL_API_KEY;

const activityLimit=5;


// Garmin authentication

async function getAccessToken(){
    if(!apiKey){
        throw new Error(
            "GARMIN_PERSONAL_API_KEY is missing."
        );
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


// Download activity file

async function downloadActivityFile(activityId,token){
    if(!/^[1-9]\d*$/.test(String(activityId))){
        throw new Error("Invalid activity ID.");
    }

    const acceptTypes=[
        "application/zip, application/x-zip-compressed, application/octet-stream",
        "*/*",
    ];

    for(const acceptType of acceptTypes){
        const response=await fetch(
            `${baseUrl}/download-service/files/activity/${activityId}`,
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

    throw new Error(
        "Garmin rejected the requested content types."
    );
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


// Extract activity FIT file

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
        filter:file=>
            file.name.toLowerCase().endsWith(".fit"),
    });

    const fitFiles=Object.values(files);

    if(fitFiles.length!==1){
        throw new Error(
            "Expected exactly one FIT file."
        );
    }

    if(!isFitFile(fitFiles[0])){
        throw new Error("Invalid extracted FIT file.");
    }

    return fitFiles[0];
}


// Decode FIT data

function decodeFitFile(data){
    const fitData=extractFitFile(data);

    const stream=Stream.fromByteArray(
        Array.from(fitData)
    );

    const decoder=new Decoder(stream);

    if(!decoder.checkIntegrity()){
        throw new Error(
            "FIT file integrity check failed."
        );
    }

    const {messages,errors}=decoder.read();

    if(errors.length>0){
        throw new Error(
            `FIT decoder reported ${errors.length} errors.`
        );
    }

    return messages;
}


// Identify relevant performance measurements

function isRelevantField(field){
    return /training|aerobic|anaerobic|vo2|heart.?rate|hrtime|hrzone|avghr|maxhr|minhr|averagehr|restinghr|threshold|recovery|effort|intensity|zone|load|fitness|stamina|workout|performance|referenceMesg|referenceIndex/i.test(
        field
    );
}

function hasValue(value){
    if(value===null||value===undefined){
        return false;
    }

    if(typeof value==="number"){
        return Number.isFinite(value);
    }

    if(Array.isArray(value)){
        return value.some(hasValue);
    }

    if(typeof value==="string"){
        return value.trim().length>0;
    }

    return typeof value==="boolean";
}


// Format measurement values

function formatValue(value){
    if(!hasValue(value)){
        return "—";
    }

    if(typeof value==="number"){
        return Number.isInteger(value)
            ?String(value)
            :value.toFixed(2);
    }

    if(typeof value==="boolean"){
        return String(value);
    }

    if(Array.isArray(value)){
        const numbers=value.filter(
            item=>typeof item==="number"&&Number.isFinite(item)
        );

        if(numbers.length===0){
            return `[${value.length} values]`;
        }

        return JSON.stringify(numbers.slice(0,15));
    }

    return "[text value]";
}


// Inspect relevant fields from an object

function printRelevantFields(label,record){
    if(
        !record ||
        typeof record!=="object"
    ){
        console.log(`\n${label}: No data available.`);

        return;
    }

    const fields=Object.entries(record)
        .filter(([field])=>isRelevantField(field))
        .map(([field,value])=>({
            field,
            value:formatValue(value),
        }));

    console.log(`\n${label}:`);

    if(fields.length===0){
        console.log(
            "No additional performance fields found."
        );

        return;
    }

    console.table(fields);
}


// Track measurement coverage

const coverage=new Map();

function recordCoverage(
    source,
    activityId,
    records,
    includeAllFields=false
){
    for(const record of records){
        if(!record||typeof record!=="object"){
            continue;
        }

        for(const [field,value] of Object.entries(record)){
            if(!includeAllFields&&!isRelevantField(field)){
                continue;
            }

            const key=`${source}:${field}`;

            if(!coverage.has(key)){
                coverage.set(key,{
                    source,
                    field,
                    activities:new Set(),
                    examples:new Set(),
                });
            }

            const item=coverage.get(key);

            if(hasValue(value)){
                item.activities.add(activityId);

                if(item.examples.size<3){
                    item.examples.add(
                        formatValue(value)
                    );
                }
            }
        }
    }
}


// Inspect FIT message group

function inspectFitGroup(
    messages,
    groupName,
    activityId,
    includeAllFields=false
){
    const records=messages[groupName]??[];

    if(!Array.isArray(records)||records.length===0){
        return;
    }

    console.log(
        `\n${groupName}: ${records.length} record(s)`
    );

    recordCoverage(
        groupName,
        activityId,
        records,
        includeAllFields
    );

    const fields=new Set();

    for(const record of records){
        for(const key of Object.keys(record)){
            if(includeAllFields||isRelevantField(key)){
                fields.add(key);
            }
        }
    }

    if(fields.size>0){
        console.log([...fields].sort());
    }
}


// Inspect one Garmin activity

async function inspectActivity(activity,token){
    const activityId=String(activity.activityId);

    if(!/^[1-9]\d*$/.test(activityId)){
        throw new Error("Invalid activity ID.");
    }

    console.log(
        `Date: ${activity.startTimeLocal??"Unknown"}`
    );

    console.log(
        `Distance: ${
            typeof activity.distance==="number"
                ?(activity.distance/1000).toFixed(2)
                :"—"
        } km`
    );

    // Activity list summary

    printRelevantFields(
        "Garmin activity summary",
        activity
    );

    recordCoverage(
        "activity_summary",
        activityId,
        [activity]
    );

    // Detailed activity response

    let detailsAvailable=false;

    try{
        const details=await garminGet(
            `/activity-service/activity/${activityId}`,
            token
        );

        if(details){
            detailsAvailable=true;

            printRelevantFields(
                "Garmin detailed summary",
                details.summaryDTO
            );

            recordCoverage(
                "activity_details",
                activityId,
                [details,details.summaryDTO]
            );
        }
    }
    catch(error){
        console.log(
            `Activity details unavailable: ${error.message}`
        );
    }

    // Original FIT activity

    console.log("\nDownloading original FIT file...");

    const data=await downloadActivityFile(
        activityId,
        token
    );

    const messages=decodeFitFile(data);

    console.log("FIT file decoded successfully.");

    const sessions=messages.sessionMesgs??[];

    if(sessions.length>0){
        printRelevantFields(
            "FIT session performance measurements",
            sessions[0]
        );

        recordCoverage(
            "fit_session",
            activityId,
            sessions
        );
    }

    // Additional FIT performance messages

    inspectFitGroup(
        messages,
        "zonesTargetMesgs",
        activityId,
        true
    );

    inspectFitGroup(
        messages,
        "timeInZoneMesgs",
        activityId,
        true
    );

    inspectFitGroup(
        messages,
        "trainingSettingsMesgs",
        activityId
    );

    inspectFitGroup(
        messages,
        "userProfileMesgs",
        activityId
    );

    inspectFitGroup(
        messages,
        "hrZoneMesgs",
        activityId,
        true
    );

    inspectFitGroup(
        messages,
        "physiologicalMetricsMesgs",
        activityId,
        true
    );

    inspectFitGroup(
        messages,
        "workoutMesgs",
        activityId
    );

    inspectFitGroup(
        messages,
        "workoutStepMesgs",
        activityId
    );

    return{
        detailsAvailable,
    };
}


// Display coverage report

function printCoverage(totalActivities){
    const rows=[...coverage.values()]
        .map(item=>({
            source:item.source,
            field:item.field,
            available:item.activities.size,
            total:totalActivities,

            coverage:`${(
                item.activities.size/
                totalActivities*100
            ).toFixed(1)}%`,

            examples:[...item.examples].join(" | ")||"—",
        }))
        .sort((a,b)=>
            a.source.localeCompare(b.source)||
            a.field.localeCompare(b.field)
        );

    console.log("\nPerformance measurement coverage:");

    if(rows.length===0){
        console.log(
            "No additional measurements discovered."
        );

        return;
    }

    console.table(rows);
}


// Main audit

async function main(){
    console.log("Andra Garmin metadata audit");
    console.log("Mode: READ ONLY\n");

    console.log("Connecting to Garmin...");

    const token=await getAccessToken();

    console.log(
        "Garmin authentication successful!"
    );

    const activities=await garminGet(
        `/activitylist-service/activities/search/activities?start=0&limit=${activityLimit}&activityType=running`,
        token
    );

    if(!Array.isArray(activities)){
        throw new Error(
            "Unexpected activity list response."
        );
    }

    if(activities.length===0){
        console.log("No running activities found.");

        return;
    }

    console.log(
        `Retrieved ${activities.length} activities.`
    );

    let successful=0;
    let failed=0;
    let detailsAvailable=0;

    for(const [index,activity] of activities.entries()){
        console.log("\n========================================");

        console.log(
            `Activity ${index+1}/${activities.length}`
        );

        console.log("========================================");

        try{
            const result=await inspectActivity(
                activity,
                token
            );

            successful++;

            if(result.detailsAvailable){
                detailsAvailable++;
            }
        }
        catch(error){
            failed++;

            console.error(
                `Activity inspection failed: ${error.message}`
            );
        }
    }

    printCoverage(activities.length);

    console.log("\nAudit summary:");

    console.table({
        activities_retrieved:activities.length,
        detailed_responses:detailsAvailable,
        fit_files_inspected:successful,
        failed,
        measurements_discovered:coverage.size,
    });

    console.log(
        "\nCoverage is measured against all retrieved activities."
    );

    console.log(
        "Unavailable measurements have not been estimated."
    );

    console.log(
        "No database records have been modified."
    );

    console.log(
        "\nGarmin metadata audit complete!"
    );

    if(failed>0){
        process.exitCode=1;
    }
}


// Execute audit

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});