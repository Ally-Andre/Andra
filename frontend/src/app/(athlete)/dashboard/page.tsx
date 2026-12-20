import AndraIcon from "@/components/icons/AndraIcon";
import styles from "./dashboard.module.css";

const racePredictions=[
    {distance:"5 km",time:"22:14"},
    {distance:"10 km",time:"46:21"},
    {distance:"Half marathon",time:"1:43:27"},
    {distance:"Marathon",time:"3:35:42"},
];

const weeklyRuns=[
    {day:"Mon",distance:6.2},
    {day:"Tue",distance:8.1},
    {day:"Wed",distance:0},
    {day:"Thu",distance:7.4},
    {day:"Fri",distance:0},
    {day:"Sat",distance:10.7},
    {day:"Sun",distance:0},
];

export default function Dashboard(){
    const weeklyDistance=weeklyRuns.reduce(
        (total,run)=>total+run.distance,0
    );

    const weeklyTarget=40;

    const weeklyProgress=Math.min(
        weeklyDistance/weeklyTarget*100,100
    );

    return (
        <div className={styles.dashboard}>

            {/* Page heading */}

            <header className={styles.header}>
                <div>
                    <h1>Ready to run!</h1>
                    <p>Your training journey starts here.</p>
                </div>

                <span className={styles.syncStatus}>
                    Example data · Garmin not connected
                </span>
            </header>

            <div className={styles.dashboardGrid}>

                {/* Today's workout */}

                <section className={`${styles.card} ${styles.workoutCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>Today&apos;s training</h2>
                        <AndraIcon name="running" size={44}/>
                    </div>

                    <h3 className={styles.workoutTitle}>
                        Easy aerobic run
                    </h3>

                    <div className={styles.metrics}>
                        <div>
                            <span>Distance</span>
                            <strong>8 km</strong>
                        </div>

                        <div>
                            <span>Pace / km</span>
                            <strong>5:50</strong>
                        </div>

                        <div>
                            <span>Duration</span>
                            <strong>47 min</strong>
                        </div>
                    </div>

                    <p className={styles.workoutDescription}>
                        Keep your effort comfortable and focus
                        on building endurance.
                    </p>

                </section>

                {/* Race countdown */}

                <section className={`${styles.card} ${styles.raceCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>Next race</h2>
                        <AndraIcon name="race-pace" size={36}/>
                    </div>

                    <p>Half marathon</p>

                    <div className={styles.raceCountdown}>
                        <strong>84</strong>
                        <span>days to go</span>
                    </div>

                    <div className={styles.raceGoal}>
                        <span>Target finish time</span>
                        <strong>1:45:00</strong>
                    </div>

                </section>

                {/* Weekly running distance */}

                <section className={`${styles.card} ${styles.weeklyCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>Weekly distance</h2>
                        <AndraIcon name="progress" size={36}/>
                    </div>

                    <div className={styles.weeklyDistance}>
                        <strong>{weeklyDistance.toFixed(1)}</strong>
                        <span>km</span>
                    </div>

                    <div
                        className={styles.progressTrack}
                        role="progressbar"
                        aria-label="Weekly distance goal"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={weeklyProgress}
                    >
                        <div
                            className={styles.progressFill}
                            style={{width:`${weeklyProgress}%`}}
                        />
                    </div>

                    <p>
                        {weeklyDistance.toFixed(1)} of {weeklyTarget} km
                    </p>

                    <div
                        className={styles.weeklyChart}
                        role="img"
                        aria-label={weeklyRuns.map(
                            run=>`${run.day}: ${run.distance} km`
                        ).join(", ")}
                    >
                        {weeklyRuns.map(run=>(
                            <div
                                key={run.day}
                                className={styles.chartColumn}
                            >
                                <div className={styles.chartTrack}>
                                    <div
                                        className={styles.chartBar}
                                        style={{
                                            height:`${run.distance/12*100}%`,
                                        }}
                                    />
                                </div>

                                <span>{run.day}</span>
                            </div>
                        ))}
                    </div>

                </section>

                {/* Andre */}

                <section className={`${styles.card} ${styles.andreCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>A word from Andre</h2>
                        <AndraIcon name="andre" size={48}/>
                    </div>

                    <h3>Trust the process.</h3>

                    <p>
                        Your consistency is paying off.
                        Keep today&apos;s run relaxed and focus
                        on building your aerobic endurance.
                    </p>

                    <span className={styles.exampleLabel}>
                        Example coaching insight
                    </span>

                </section>

                {/* Race predictions */}

                <section className={`${styles.card} ${styles.predictionsCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>Race predictions</h2>
                        <AndraIcon name="race-pace" size={36}/>
                    </div>

                    <p className={styles.muted}>
                        Example estimates
                    </p>

                    <div className={styles.predictionList}>
                        {racePredictions.map(prediction=>(
                            <div
                                key={prediction.distance}
                                className={styles.predictionRow}
                            >
                                <span>{prediction.distance}</span>
                                <strong>{prediction.time}</strong>
                            </div>
                        ))}
                    </div>

                    <p className={styles.predictionNote}>
                        Half marathon estimated range: 1:41–1:47.
                    </p>

                </section>

                {/* Latest activity */}

                <section className={`${styles.card} ${styles.activityCard}`}>

                    <div className={styles.cardHeader}>
                        <h2>Latest activity</h2>
                        <AndraIcon name="running" size={36}/>
                    </div>

                    <h3>Weekend long run</h3>

                    <p className={styles.muted}>
                        Saturday · Example activity
                    </p>

                    <div className={styles.metrics}>
                        <div>
                            <span>Distance</span>
                            <strong>10.7 km</strong>
                        </div>

                        <div>
                            <span>Avg. pace</span>
                            <strong>5:48</strong>
                        </div>

                        <div>
                            <span>Avg. HR</span>
                            <strong>148</strong>
                        </div>
                    </div>

                </section>

            </div>
        </div>
    );
}