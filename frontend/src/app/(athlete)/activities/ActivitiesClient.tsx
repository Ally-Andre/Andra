"use client";

import{ useState } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import type{ Database } from "@/types/database";
import styles from "./activities.module.css";


// Activity types

type Activity=Pick<
    Database["public"]["Tables"]["activities"]["Row"],
    | "id"
    | "name"
    | "source"
    | "sport"
    | "started_at"
    | "distance_m"
    | "timer_time_seconds"
    | "average_speed_mps"
>;

const filters=[
    "All",
    "Under 5 km",
    "5–10 km",
    "10+ km",
] as const;

type ActivityFilter=typeof filters[number];

interface ActivitiesClientProps{
    activities:Activity[];
    weeklyDistance:number;
    weeklyDuration:number;
    weeklyRuns:number;
}


// Format duration

function formatTime(seconds:number|null){
    if(
        seconds===null ||
        !Number.isFinite(seconds) ||
        seconds<0
    ){
        return "—";
    }

    const total=Math.round(seconds);

    const hours=Math.floor(total/3600);

    const minutes=Math.floor(
        (total%3600)/60
    );

    const remainingSeconds=total%60;

    if(hours>0){
        return `${hours}:${String(minutes).padStart(2,"0")}:${String(
            remainingSeconds
        ).padStart(2,"0")}`;
    }

    return `${minutes}:${String(
        remainingSeconds
    ).padStart(2,"0")}`;
}


// Format activity date

function formatDate(value:string){
    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            day:"numeric",
            month:"short",
            year:"numeric",
            timeZone:"Africa/Johannesburg",
        }
    ).format(new Date(value));
}


// Format activity pace

function getPace(activity:Activity){
    if(
        activity.average_speed_mps!==null &&
        activity.average_speed_mps>0
    ){
        return 1000/activity.average_speed_mps;
    }

    if(
        activity.distance_m!==null &&
        activity.distance_m>0 &&
        activity.timer_time_seconds!==null &&
        activity.timer_time_seconds>0
    ){
        return activity.timer_time_seconds/
            (activity.distance_m/1000);
    }

    return null;
}


// Format activity source

function formatSource(source:string){
    switch(source){
        case "garmin":
            return "Garmin";

        case "manual":
            return "Manual activity";

        case "fit":
            return "FIT import";

        default:
            return "Running";
    }
}


// Filter activities

function matchesFilter(
    activity:Activity,
    filter:ActivityFilter
){
    if(filter==="All"){
        return true;
    }

    if(activity.distance_m===null){
        return false;
    }

    const distance=activity.distance_m/1000;

    switch(filter){
        case "Under 5 km":
            return distance<5;

        case "5–10 km":
            return distance>=5 && distance<10;

        case "10+ km":
            return distance>=10;

        default:
            return true;
    }
}


// Activities client component

export default function ActivitiesClient({
    activities,
    weeklyDistance,
    weeklyDuration,
    weeklyRuns,
}:ActivitiesClientProps){

    const [filter,setFilter]=useState<ActivityFilter>("All");

    const filteredActivities=activities.filter(
        activity=>matchesFilter(activity,filter)
    );


    return (
        <div className={styles.activities}>

            <header className={styles.header}>
                <h1>Every step counts.</h1>

                <p>
                    Your running history
                </p>
            </header>


            {/* Weekly summary */}

            <section className={styles.weeklySummary}>

                <div className={styles.mainStat}>

                    <strong>
                        {weeklyDistance.toFixed(1)}
                        <span> km</span>
                    </strong>

                    <p>Distance this week</p>

                </div>

                <div className={styles.secondaryStat}>

                    <strong>{weeklyRuns}</strong>

                    <p>Completed runs this week</p>

                </div>

                <div className={styles.secondaryStat}>

                    <strong>
                        {formatTime(weeklyDuration)}
                    </strong>

                    <p>Running time this week</p>

                </div>

                <AndraIcon
                    name="progress"
                    size={46}
                    className={styles.summaryIcon}
                />

            </section>


            {/* Activity history */}

            <section className={styles.history}>

                <div className={styles.sectionHeader}>

                    <h2>Recent runs</h2>

                    <span>
                        {filteredActivities.length} activities
                    </span>

                </div>


                {/* Activity filters */}

                <div
                    className={styles.filters}
                    role="group"
                    aria-label="Filter activities"
                >

                    {filters.map(item=>(
                        <button
                            key={item}
                            type="button"
                            aria-pressed={filter===item}
                            className={`${styles.filter} ${
                                filter===item
                                    ?styles.activeFilter
                                    :""
                            }`}
                            onClick={()=>setFilter(item)}
                        >
                            {item}
                        </button>
                    ))}

                </div>


                {/* Activity list */}

                <div className={styles.activityList}>

                    {filteredActivities.map(activity=>{
                        const pace=getPace(activity);

                        return (
                            <Link
                                key={activity.id}
                                href={`/activities/${activity.id}`}
                                className={styles.activityRow}
                            >

                                <div className={styles.activityIcon}>

                                    <AndraIcon
                                        name="running"
                                        size={32}
                                    />

                                </div>

                                <div className={styles.activityInfo}>

                                    <strong>
                                        {activity.name}
                                    </strong>

                                    <span>
                                        {formatDate(activity.started_at)}
                                        {" · "}
                                        {formatSource(activity.source)}
                                    </span>

                                </div>


                                {/* Distance */}

                                <div className={styles.activityMetric}>

                                    <strong>
                                        {activity.distance_m===null
                                            ?"—"
                                            :`${(
                                                activity.distance_m/1000
                                            ).toFixed(2)} km`
                                        }
                                    </strong>

                                    <span>Distance</span>

                                </div>


                                {/* Average pace */}

                                <div
                                    className={`${styles.activityMetric} ${styles.pace}`}
                                >

                                    <strong>
                                        {formatTime(pace)}
                                    </strong>

                                    <span>Pace / km</span>

                                </div>


                                {/* Duration */}

                                <div
                                    className={`${styles.activityMetric} ${styles.duration}`}
                                >

                                    <strong>
                                        {formatTime(
                                            activity.timer_time_seconds
                                        )}
                                    </strong>

                                    <span>Duration</span>

                                </div>


                                {/* Activity detail link */}

                                <span
                                    className={styles.arrow}
                                    aria-hidden={true}
                                >
                                    →
                                </span>

                            </Link>
                        );
                    })}


                    {/* Empty activity state */}

                    {filteredActivities.length===0 && (
                        <p className={styles.empty}>

                            {activities.length===0
                                ?"No running activities imported yet."
                                :"No runs match this filter."
                            }

                        </p>
                    )}

                </div>

            </section>


            {/* Synchronisation status */}

            <p className={styles.syncStatus}>

                {activities.length>0
                    ?`Showing ${activities.length} recorded activities`
                    :"Waiting for activity synchronisation"
                }

            </p>

        </div>
    );
}