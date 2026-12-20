"use client";

import{ useState } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import{
    activities,
    filters,
    formatTime,
    getMetrics,
} from "./data";
import type{ ActivityFilter } from "./data";
import styles from "./activities.module.css";

export default function Activities(){
    const [filter,setFilter]=useState<ActivityFilter>("All");

    const filteredActivities=activities.filter(
        activity=>filter==="All"||activity.type===filter
    );

    const weeklyDistance=activities.reduce(
        (total,activity)=>total+getMetrics(activity).distance,0
    );

    const weeklyDuration=activities.reduce(
        (total,activity)=>total+getMetrics(activity).duration,0
    );

    return (
        <div className={styles.activities}>

            <header className={styles.header}>
                <h1>Every step counts.</h1>
                <p>Your activities · Example data</p>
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
                    <strong>{activities.length}</strong>
                    <p>Completed runs</p>
                </div>

                <div className={styles.secondaryStat}>
                    <strong>{formatTime(weeklyDuration)}</strong>
                    <p>Total running time</p>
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

                <div className={styles.activityList}>

                    {filteredActivities.map(activity=>{
                        const metrics=getMetrics(activity);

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
                                    <strong>{activity.name}</strong>

                                    <span>
                                        {activity.date}
                                        {" · "}
                                        {activity.type}
                                    </span>
                                </div>

                                <div className={styles.activityMetric}>
                                    <strong>
                                        {metrics.distance.toFixed(1)} km
                                    </strong>

                                    <span>Distance</span>
                                </div>

                                <div className={`${styles.activityMetric} ${styles.pace}`}>
                                    <strong>
                                        {formatTime(metrics.pace)}
                                    </strong>

                                    <span>Pace / km</span>
                                </div>

                                <div className={`${styles.activityMetric} ${styles.duration}`}>
                                    <strong>
                                        {formatTime(metrics.duration)}
                                    </strong>

                                    <span>Duration</span>
                                </div>

                                <span
                                    className={styles.arrow}
                                    aria-hidden={true}
                                >
                                    →
                                </span>

                            </Link>
                        );
                    })}

                    {filteredActivities.length===0 && (
                        <p className={styles.empty}>
                            No activities found.
                        </p>
                    )}

                </div>

            </section>

            {/* Connection status */}

            <p className={styles.syncStatus}>
                Garmin not connected · Showing example activities
            </p>

        </div>
    );
}