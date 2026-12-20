import Link from "next/link";
import{ redirect } from "next/navigation";
import{ createClient } from "@/lib/supabase/server";
import AndraIcon from "@/components/icons/AndraIcon";
import styles from "./dashboard.module.css";

const days=[
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
];

const dayMilliseconds=24*60*60*1000;
const timezoneOffset=2*60*60*1000;

const linkStyle={
    color:"inherit",
    fontSize:13,
    textDecoration:"underline",
    fontWeight:600,
} as const;


// Calculate start of current week

function getWeekStart(now:Date){
    const localDate=new Date(
        now.getTime()+timezoneOffset
    );

    const day=localDate.getUTCDay();

    const daysSinceMonday=(day+6)%7;

    localDate.setUTCDate(
        localDate.getUTCDate()-daysSinceMonday
    );

    localDate.setUTCHours(0,0,0,0);

    return localDate.getTime()-timezoneOffset;
}


// Get local calendar date

function getLocalDate(now:Date){
    return new Date(
        now.getTime()+timezoneOffset
    ).toISOString().slice(0,10);
}


// Calculate race countdown

function getDaysRemaining(
    raceDate:string,
    today:string
){
    const raceTimestamp=Date.parse(
        `${raceDate}T00:00:00Z`
    );

    const todayTimestamp=Date.parse(
        `${today}T00:00:00Z`
    );

    return Math.max(
        0,
        Math.round(
            (raceTimestamp-todayTimestamp)/
            dayMilliseconds
        )
    );
}


// Format dates

function formatDate(value:string){
    return new Intl.DateTimeFormat("en-ZA",{
        weekday:"long",
        day:"numeric",
        month:"long",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(new Date(value));
}


// Format time

function formatTime(seconds:number|null){
    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<0
    ){
        return "—";
    }

    const rounded=Math.round(seconds);

    const hours=Math.floor(rounded/3600);

    const minutes=Math.floor(
        (rounded%3600)/60
    );

    const remainder=rounded%60;

    if(hours>0){
        return `${hours}:${String(
            minutes
        ).padStart(2,"0")}:${String(
            remainder
        ).padStart(2,"0")}`;
    }

    return `${minutes}:${String(
        remainder
    ).padStart(2,"0")}`;
}


// Format duration

function formatDuration(seconds:number){
    const totalMinutes=Math.round(seconds/60);

    const hours=Math.floor(totalMinutes/60);

    const minutes=totalMinutes%60;

    if(hours>0){
        return `${hours}h ${minutes}m`;
    }

    return `${minutes} min`;
}


// Calculate average pace

function calculatePace(
    speed:number|null,
    distance:number|null,
    duration:number|null
){
    if(speed!==null && speed>0){
        return 1000/speed;
    }

    if(
        distance!==null &&
        distance>0 &&
        duration!==null &&
        duration>0
    ){
        return duration/(distance/1000);
    }

    return null;
}


// Dashboard

export default async function Dashboard(){
    const supabase=await createClient();


    // Verify authenticated athlete

    const {
        data:{user},
        error:authError,
    }=await supabase.auth.getUser();

    if(authError || !user){
        redirect("/auth/login");
    }


    // Calculate date ranges

    const now=new Date();

    const today=getLocalDate(now);

    const weekStart=getWeekStart(now);

    const previousWeekStart=
        weekStart-7*dayMilliseconds;

    const todayIndex=Math.floor(
        (now.getTime()-weekStart)/dayMilliseconds
    );


    // Retrieve dashboard data

    const [
        activityResult,
        historyResult,
        activityCountResult,
        raceResult,
    ]=await Promise.all([

        // Latest activity

        supabase
            .from("activities")
            .select(`
                id,
                name,
                source,
                started_at,
                distance_m,
                timer_time_seconds,
                average_speed_mps,
                average_heart_rate_bpm
            `)
            .eq("user_id",user.id)
            .eq("sport","running")
            .lte("started_at",now.toISOString())
            .order("started_at",{
                ascending:false,
            })
            .limit(1)
            .maybeSingle(),

        // Current and previous week

        supabase
            .from("activities")
            .select(`
                id,
                started_at,
                distance_m,
                timer_time_seconds
            `)
            .eq("user_id",user.id)
            .eq("sport","running")
            .gte(
                "started_at",
                new Date(previousWeekStart).toISOString()
            )
            .lte(
                "started_at",
                now.toISOString()
            )
            .order("started_at",{
                ascending:true,
            }),

        // Total Garmin activities

        supabase
            .from("activities")
            .select("id",{
                count:"exact",
                head:true,
            })
            .eq("user_id",user.id)
            .eq("sport","running")
            .eq("source","garmin"),

        // Upcoming race goal

        supabase
            .from("race_goals")
            .select(`
                id,
                race_name,
                race_date,
                distance_m,
                target_time_seconds,
                is_primary
            `)
            .eq("user_id",user.id)
            .gte("race_date",today)
            .order("race_date",{
                ascending:true,
            })
            .order("is_primary",{
                ascending:false,
            })
            .limit(1)
            .maybeSingle(),

    ]);


    // Handle database errors

    if(
        activityResult.error ||
        historyResult.error ||
        activityCountResult.error
    ){
        console.error(
            "Dashboard data retrieval failed:",
            activityResult.error?.message??
            historyResult.error?.message??
            activityCountResult.error?.message
        );

        return (
            <div className={styles.dashboard}>

                <header className={styles.header}>

                    <div>
                        <h1>Ready to run!</h1>

                        <p>
                            Unable to retrieve your training data.
                            Please refresh the page.
                        </p>
                    </div>

                </header>

            </div>
        );
    }


    // Prepare activity data

    const latestActivity=activityResult.data;

    const totalActivities=activityCountResult.count??0;

    const history=historyResult.data??[];


    // Current week statistics

    const currentWeekActivities=history.filter(
        activity=>
            new Date(activity.started_at).getTime()>=weekStart
    );

    const weeklyDistance=currentWeekActivities.reduce(
        (total,activity)=>total+(activity.distance_m??0),
        0
    )/1000;

    const weeklyDuration=currentWeekActivities.reduce(
        (total,activity)=>
            total+(activity.timer_time_seconds??0),
        0
    );

    const weeklyRunCount=currentWeekActivities.length;


    // Previous week statistics

    const previousWeekActivities=history.filter(
        activity=>
            new Date(activity.started_at).getTime()<weekStart
    );

    const previousWeeklyDistance=previousWeekActivities.reduce(
        (total,activity)=>total+(activity.distance_m??0),
        0
    )/1000;


    // Prepare weekly chart

    const weeklyRuns=days.map((day,index)=>{

        const start=weekStart+index*dayMilliseconds;

        const end=start+dayMilliseconds;

        const dailyActivities=currentWeekActivities.filter(
            activity=>{
                const timestamp=new Date(
                    activity.started_at
                ).getTime();

                return timestamp>=start && timestamp<end;
            }
        );

        const distance=dailyActivities.reduce(
            (total,activity)=>total+(activity.distance_m??0),
            0
        )/1000;

        return {
            day,
            distance,
            isToday:index===todayIndex,
        };
    });

    const chartMaximum=Math.max(
        ...weeklyRuns.map(run=>run.distance),
        1
    );


    // Latest activity pace

    const latestPace=latestActivity
        ?calculatePace(
            latestActivity.average_speed_mps,
            latestActivity.distance_m,
            latestActivity.timer_time_seconds
        )
        :null;


    // Race countdown

    const nextRace=raceResult.data;

    const daysRemaining=nextRace?.race_date
        ?getDaysRemaining(nextRace.race_date,today)
        :null;


    return (
        <div className={styles.dashboard}>


            {/* Page heading */}

            <header className={styles.header}>

                <div>
                    <h1>Ready to run!</h1>

                    <p>{formatDate(now.toISOString())}</p>
                </div>

                <span className={styles.syncStatus}>

                    {totalActivities>0
                        ?`${totalActivities} Garmin activities imported`
                        :"No Garmin activities imported yet"
                    }

                </span>

            </header>


            <div className={styles.dashboardGrid}>


                {/* Latest activity */}

                <section
                    className={`${styles.card} ${styles.workoutCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>Latest activity</h2>

                        <AndraIcon
                            name="running"
                            size={44}
                        />

                    </div>

                    {latestActivity ? (
                        <>

                            <h3 className={styles.workoutTitle}>

                                {latestActivity.name}

                            </h3>

                            <div className={styles.metrics}>

                                <div>

                                    <span>Distance</span>

                                    <strong>

                                        {latestActivity.distance_m===null
                                            ?"—"
                                            :`${(
                                                latestActivity.distance_m/1000
                                            ).toFixed(2)} km`
                                        }

                                    </strong>

                                </div>

                                <div>

                                    <span>Pace / km</span>

                                    <strong>

                                        {formatTime(latestPace)}

                                    </strong>

                                </div>

                                <div>

                                    <span>Duration</span>

                                    <strong>

                                        {formatTime(
                                            latestActivity.timer_time_seconds
                                        )}

                                    </strong>

                                </div>

                            </div>

                            <div className={styles.workoutDescription}>

                                <p>

                                    {formatDate(
                                        latestActivity.started_at
                                    )}

                                    {latestActivity.average_heart_rate_bpm!==null
                                        ?` · ${latestActivity.average_heart_rate_bpm} bpm avg.`
                                        :""
                                    }

                                </p>

                                <Link
                                    href={`/activities/${latestActivity.id}`}
                                    style={linkStyle}
                                >
                                    Explore this run →
                                </Link>

                            </div>

                        </>
                    ):(
                        <>

                            <h3 className={styles.workoutTitle}>

                                Your journey starts here.

                            </h3>

                            <p>
                                Import your first running activity
                                to explore your performance.
                            </p>

                            <Link
                                href="/activities"
                                style={linkStyle}
                            >
                                View activities →
                            </Link>

                        </>
                    )}

                </section>


                {/* Upcoming race */}

                <section
                    className={`${styles.card} ${styles.raceCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>Next race</h2>

                        <AndraIcon
                            name="race-pace"
                            size={36}
                        />

                    </div>

                    {raceResult.error ? (

                        <p>
                            Race information is temporarily unavailable.
                        </p>

                    ):nextRace && daysRemaining!==null ? (
                        <>

                            <h3>

                                {nextRace.race_name}

                            </h3>

                            <p>

                                {Number(
                                    (nextRace.distance_m/1000).toFixed(2)
                                )} km

                                {nextRace.is_primary
                                    ?" · Primary goal"
                                    :""
                                }

                            </p>

                            <div className={styles.raceCountdown}>

                                <strong>

                                    {daysRemaining}

                                </strong>

                                <span>

                                    {daysRemaining===0
                                        ?"Race day!"
                                        :daysRemaining===1
                                            ?"day to go"
                                            :"days to go"
                                    }

                                </span>

                            </div>

                            <div className={styles.raceGoal}>

                                <span>Target finish time</span>

                                <strong>

                                    {nextRace.target_time_seconds===null
                                        ?"Not set"
                                        :formatTime(
                                            nextRace.target_time_seconds
                                        )
                                    }

                                </strong>

                            </div>

                            {nextRace.race_date && (
                                <p className={styles.muted}>

                                    {formatDate(
                                        nextRace.race_date
                                    )}

                                </p>
                            )}

                        </>
                    ):(
                        <>

                            <h3>
                                Find your next finish line.
                            </h3>

                            <p>
                                No upcoming race has been scheduled.
                            </p>

                        </>
                    )}

                    <Link
                        href="/settings"
                        style={linkStyle}
                    >
                        View goal settings →
                    </Link>

                </section>


                {/* Weekly distance */}

                <section
                    className={`${styles.card} ${styles.weeklyCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>Weekly distance</h2>

                        <AndraIcon
                            name="progress"
                            size={36}
                        />

                    </div>

                    <div className={styles.weeklyDistance}>

                        <strong>

                            {weeklyDistance.toFixed(1)}

                        </strong>

                        <span>km</span>

                    </div>

                    <p>

                        Last week: {previousWeeklyDistance.toFixed(1)} km

                    </p>

                    <div
                        className={styles.weeklyChart}
                        role="img"
                        aria-label={weeklyRuns.map(
                            run=>`${run.day}: ${run.distance.toFixed(2)} km`
                        ).join(", ")}
                    >

                        {weeklyRuns.map(run=>(
                            <div
                                key={run.day}
                                className={styles.chartColumn}
                                title={`${run.day}: ${run.distance.toFixed(2)} km`}
                            >

                                <div className={styles.chartTrack}>

                                    <div
                                        className={styles.chartBar}
                                        style={{
                                            height:`${
                                                run.distance/chartMaximum*100
                                            }%`,

                                            background:run.isToday
                                                ?"var(--colour-violet)"
                                                :"var(--colour-periwinkle)",
                                        }}
                                    />

                                </div>

                                <span>{run.day}</span>

                            </div>
                        ))}

                    </div>

                    <Link
                        href="/activities"
                        style={linkStyle}
                    >
                        View running history →
                    </Link>

                </section>


                {/* Andre */}

                <section
                    className={`${styles.card} ${styles.andreCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>A word from Andre</h2>

                        <AndraIcon
                            name="andre"
                            size={48}
                        />

                    </div>

                    <h3>Every step tells a story.</h3>

                    <p>

                        {totalActivities>0
                            ?`Your ${totalActivities} imported runs are ready for personalised training analysis.`
                            :"Import your running history to begin building a picture of your training."
                        }

                    </p>

                    <span className={styles.exampleLabel}>
                        Personalised coaching not yet enabled
                    </span>

                </section>


                {/* Race predictions */}

                <section
                    className={`${styles.card} ${styles.predictionsCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>Race predictions</h2>

                        <AndraIcon
                            name="race-pace"
                            size={36}
                        />

                    </div>

                    <div className={styles.predictionList}>

                        {[
                            "5 km",
                            "10 km",
                            "Half marathon",
                            "Marathon",
                        ].map(distance=>(
                            <div
                                key={distance}
                                className={styles.predictionRow}
                            >

                                <span>{distance}</span>

                                <strong>—</strong>

                            </div>
                        ))}

                    </div>

                    <p className={styles.predictionNote}>
                        Predictions will become available once
                        the performance estimation engine is enabled.
                    </p>

                </section>


                {/* Weekly training summary */}

                <section
                    className={`${styles.card} ${styles.activityCard}`}
                >

                    <div className={styles.cardHeader}>

                        <h2>Your week</h2>

                        <AndraIcon
                            name="progress"
                            size={36}
                        />

                    </div>

                    <div className={styles.metrics}>

                        <div>

                            <span>Runs</span>

                            <strong>
                                {weeklyRunCount}
                            </strong>

                        </div>

                        <div>

                            <span>Running time</span>

                            <strong>

                                {formatDuration(weeklyDuration)}

                            </strong>

                        </div>

                        <div>

                            <span>Avg. distance</span>

                            <strong>

                                {weeklyRunCount>0
                                    ?`${(
                                        weeklyDistance/weeklyRunCount
                                    ).toFixed(1)} km`
                                    :"—"
                                }

                            </strong>

                        </div>

                    </div>

                    <p className={styles.muted}>
                        Your weekly running summary,
                        based on recorded activities.
                    </p>

                    <Link
                        href="/training"
                        style={linkStyle}
                    >
                        View training plan →
                    </Link>

                </section>

            </div>

        </div>
    );
}