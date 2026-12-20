import{ createClient } from "@supabase/supabase-js";

const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const email=process.env.ANDRA_LOGIN_EMAIL;

const password=process.env.ANDRA_LOGIN_PASSWORD;


// Validate environment variables

function validateEnvironment(){
    const variables={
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


// Create Supabase client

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
    console.log("\nAuthenticating athlete...");

    const {data,error}=await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if(error){
        throw new Error(
            `Authentication failed: ${error.message}`
        );
    }

    if(!data.user || !data.session){
        throw new Error("No authenticated session received.");
    }

    const {
        data:verifiedData,
        error:verificationError,
    }=await supabase.auth.getUser();

    if(verificationError || !verifiedData.user){
        throw new Error("User verification failed.");
    }

    console.log("Supabase authentication successful!");
    console.log("Athlete identity verified.");

    return verifiedData.user;
}


// Test database access

async function testDatabaseAccess(supabase){
    console.log("\nChecking database access...");

    const tables=[
        "athlete_profiles",
        "race_goals",
        "training_plans",
        "planned_workouts",
        "workout_steps",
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
            });

        results.push({
            table,
            access:error?"FAILED":"OK",
            records:error?"-":count,
            error:error?.message??"-",
        });
    }

    console.table(results);

    const failed=results.filter(
        result=>result.access==="FAILED"
    );

    if(failed.length>0){
        throw new Error(
            `${failed.length} database access tests failed.`
        );
    }

    console.log("All database access tests passed.");
}


// Main test

async function main(){
    validateEnvironment();

    console.log("Connecting to Supabase...");

    const supabase=createSupabaseClient();

    await authenticateAthlete(supabase);

    try{
        await testDatabaseAccess(supabase);

        console.log("\nNo database records were modified.");

        console.log("Supabase connection test complete!");
    }
    finally{
        await supabase.auth.signOut({
            scope:"local",
        });
    }
}


// Execute test

main().catch(error=>{
    console.error(`\nError: ${error.message}`);

    process.exitCode=1;
});