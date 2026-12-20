"use client";

import{ useState } from "react";
import type{ FormEvent } from "react";
import AndraIcon from "@/components/icons/AndraIcon";
import{
    days,
    fullDays,
    raceDistances,
} from "@/lib/athlete";
import type{
    AthleteProfile,
    RaceDistance,
    Day,
} from "@/lib/athlete";
import{ saveAthleteSettings } from "./actions";
import styles from "./settings.module.css";

interface SettingsClientProps{
    initialProfile:AthleteProfile;
    garminActivityCount:number|null;
}

export default function SettingsClient({
    initialProfile,
    garminActivityCount,
}:SettingsClientProps){

    const [profile,setProfile]=useState(initialProfile);

    const [status,setStatus]=useState("");

    const [error,setError]=useState("");

    const [saving,setSaving]=useState(false);


    // Update draft preferences

    function updateProfile<K extends keyof AthleteProfile>(
        key:K,
        value:AthleteProfile[K]
    ){
        setProfile(previous=>({
            ...previous,
            [key]:value,
        }));

        setStatus("");

        setError("");
    }


    // Toggle preferred running days

    function toggleDay(day:Day){
        setProfile(previous=>{
            const runningDays=previous.runningDays.includes(day)
                ?previous.runningDays.filter(
                    item=>item!==day
                )
                :days.filter(
                    item=>previous.runningDays.includes(item)||
                        item===day
                );

            const longRunDay=runningDays.includes(
                previous.longRunDay as Day
            )
                ?previous.longRunDay
                :runningDays[0]??"";

            return {
                ...previous,
                runningDays,
                longRunDay,
            };
        });

        setStatus("");

        setError("");
    }


    // Save preferences to Supabase

    async function handleSave(
        event:FormEvent<HTMLFormElement>
    ){
        event.preventDefault();

        if(saving){
            return;
        }

        setSaving(true);

        setError("");

        setStatus("");

        try{
            const result=await saveAthleteSettings(profile);

            if(!result.success){
                setError(result.message);
                return;
            }

            setProfile(previous=>({
                ...previous,
                name:previous.name.trim(),
                raceName:previous.raceName.trim(),
            }));

            setStatus(result.message);

        }catch{
            setError(
                "Unable to confirm your settings were saved. Please try again."
            );

        }finally{
            setSaving(false);
        }
    }


    return (
        <div className={styles.settings}>

            <header className={styles.header}>

                <h1>Make it yours.</h1>

                <p>Your running profile and preferences</p>

            </header>


            {/* Profile overview */}

            <section className={styles.profileOverview}>

                <div className={styles.profileHeader}>

                    <div className={styles.profileAvatar}>
                        {profile.name.trim()
                            ?profile.name.trim()[0].toUpperCase()
                            :"A"}
                    </div>

                    <div>
                        <h2>
                            {profile.name||"Your runner profile"}
                        </h2>

                        <p>
                            {profile.raceName
                                ?`${profile.raceDistance} training`
                                :"Personal training profile"}
                        </p>
                    </div>

                </div>

                <div className={styles.profileMetrics}>

                    <div>
                        <span>Target finish time</span>

                        <strong>
                            {profile.goalTime||"Not set"}
                        </strong>
                    </div>

                    <div>
                        <span>Preferred running days</span>

                        <strong>
                            {profile.runningDays.length} per week
                        </strong>
                    </div>

                </div>

            </section>


            {/* Settings form */}

            <form
                className={styles.settingsForm}
                onSubmit={handleSave}
                aria-busy={saving}
            >

                <fieldset
                    className={styles.settingsGrid}
                    disabled={saving}
                    style={{
                        border:0,
                        margin:0,
                        padding:0,
                        minWidth:0,
                    }}
                >

                    {/* Athlete information */}

                    <section className={styles.section}>

                        <div className={styles.sectionHeader}>

                            <h2>Athlete profile</h2>

                            <AndraIcon
                                name="settings"
                                size={30}
                            />

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="name">Name</label>

                            <input
                                id="name"
                                type="text"
                                autoComplete="given-name"
                                maxLength={60}
                                placeholder="Your name"
                                value={profile.name}
                                onChange={event=>updateProfile(
                                    "name",
                                    event.target.value
                                )}
                            />

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="experience">
                                Running experience
                            </label>

                            <select
                                id="experience"
                                value={profile.experience}
                                onChange={event=>updateProfile(
                                    "experience",
                                    event.target.value
                                )}
                            >
                                <option value="">
                                    Select your experience
                                </option>

                                <option value="beginner">
                                    Beginner
                                </option>

                                <option value="intermediate">
                                    Intermediate
                                </option>

                                <option value="experienced">
                                    Experienced
                                </option>

                            </select>

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="weeklyDistance">
                                Current weekly distance
                            </label>

                            <input
                                id="weeklyDistance"
                                type="number"
                                min={0}
                                step={0.1}
                                placeholder="km per week"
                                value={profile.weeklyDistance}
                                onChange={event=>updateProfile(
                                    "weeklyDistance",
                                    event.target.value
                                )}
                            />

                            <small>
                                Your recent average running distance.
                            </small>

                        </div>

                    </section>


                    {/* Race goal */}

                    <section className={styles.section}>

                        <div className={styles.sectionHeader}>

                            <h2>Your next race</h2>

                            <AndraIcon
                                name="race-pace"
                                size={30}
                            />

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="raceName">
                                Race name
                            </label>

                            <input
                                id="raceName"
                                type="text"
                                maxLength={100}
                                placeholder="Name your race"
                                value={profile.raceName}
                                onChange={event=>updateProfile(
                                    "raceName",
                                    event.target.value
                                )}
                            />

                            <small>
                                Leave blank if you have not chosen
                                a race yet.
                            </small>

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="raceDistance">
                                Race distance
                            </label>

                            <select
                                id="raceDistance"
                                value={profile.raceDistance}
                                onChange={event=>updateProfile(
                                    "raceDistance",
                                    event.target.value as RaceDistance
                                )}
                            >

                                {raceDistances.map(distance=>(
                                    <option
                                        key={distance}
                                        value={distance}
                                    >
                                        {distance}
                                    </option>
                                ))}

                            </select>

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="raceDate">
                                Race date
                            </label>

                            <input
                                id="raceDate"
                                type="date"
                                value={profile.raceDate}
                                onChange={event=>updateProfile(
                                    "raceDate",
                                    event.target.value
                                )}
                            />

                        </div>

                        <div className={styles.field}>

                            <label htmlFor="goalTime">
                                Target finish time
                            </label>

                            <input
                                id="goalTime"
                                type="text"
                                placeholder="1:45:00"
                                value={profile.goalTime}
                                onChange={event=>updateProfile(
                                    "goalTime",
                                    event.target.value
                                )}
                            />

                            <small>Use h:mm:ss or m:ss</small>

                        </div>

                    </section>


                    {/* Training preferences */}

                    <section className={styles.section}>

                        <div className={styles.sectionHeader}>

                            <h2>Your training week</h2>

                            <AndraIcon
                                name="calendar"
                                size={30}
                            />

                        </div>

                        <p className={styles.description}>
                            Which days work best for you?
                        </p>

                        <div
                            className={styles.daySelector}
                            role="group"
                            aria-label="Preferred running days"
                        >

                            {days.map(day=>(
                                <button
                                    key={day}
                                    type="button"
                                    aria-pressed={
                                        profile.runningDays.includes(day)
                                    }
                                    className={`${styles.dayButton} ${
                                        profile.runningDays.includes(day)
                                            ?styles.activeDay
                                            :""
                                    }`}
                                    onClick={()=>toggleDay(day)}
                                >
                                    {day}
                                </button>
                            ))}

                        </div>

                        <div className={styles.daySummary}>
                            {profile.runningDays.length} preferred
                            running days per week
                        </div>

                        <div className={styles.field}>

                            <label htmlFor="longRunDay">
                                Preferred long-run day
                            </label>

                            <select
                                id="longRunDay"
                                value={profile.longRunDay}
                                disabled={profile.runningDays.length===0}
                                onChange={event=>updateProfile(
                                    "longRunDay",
                                    event.target.value as Day|""
                                )}
                            >

                                <option value="">
                                    No preference
                                </option>

                                {profile.runningDays.map(day=>(
                                    <option
                                        key={day}
                                        value={day}
                                    >
                                        {fullDays[day]}
                                    </option>
                                ))}

                            </select>

                        </div>

                        <p className={styles.description}>
                            These preferences will help Andra
                            structure your training around your
                            availability.
                        </p>

                    </section>


                    {/* Andre preferences */}

                    <section className={styles.coaching}>

                        <div className={styles.sectionHeader}>

                            <h2>Your coach, your way.</h2>

                            <AndraIcon
                                name="andre"
                                size={38}
                            />

                        </div>

                        <p>
                            Decide how you would like Andre to
                            handle routine training adjustments.
                        </p>

                        <label className={styles.checkboxRow}>

                            <input
                                type="checkbox"
                                checked={profile.reviewChanges}
                                onChange={event=>updateProfile(
                                    "reviewChanges",
                                    event.target.checked
                                )}
                            />

                            <div>

                                <strong>
                                    Review proposed changes
                                </strong>

                                <span>
                                    Ask for approval before applying
                                    routine training adjustments.
                                </span>

                            </div>

                        </label>

                        <small>
                            Significant training changes will
                            require your approval regardless
                            of this preference. This setting
                            will be used once the training
                            engine is connected.
                        </small>

                    </section>

                </fieldset>


                {/* Save preferences */}

                <div className={styles.saveSection}>

                    <button
                        type="submit"
                        className={styles.saveButton}
                        disabled={saving}
                    >
                        {saving
                            ?"Saving preferences..."
                            :"Save my preferences"}
                    </button>

                    <p
                        role="status"
                        className={styles.success}
                    >
                        {status}
                    </p>

                    {error&&(
                        <p
                            role="alert"
                            className={styles.error}
                        >
                            {error}
                        </p>
                    )}

                </div>

            </form>


            {/* Connections */}

            <section className={styles.connections}>

                <h2>Connections</h2>

                <div className={styles.connectionRow}>

                    <AndraIcon
                        name="running"
                        size={32}
                    />

                    <div>

                        <strong>Garmin Connect</strong>

                        <span>
                            {garminActivityCount===null
                                ?"Unable to check imported activities"
                                :`${garminActivityCount} imported Garmin activities`}
                        </span>

                    </div>

                    <span className={styles.connectionStatus}>
                        {garminActivityCount===null
                            ?"Unknown"
                            :garminActivityCount>0
                                ?"Imported"
                                :"No imports"}
                    </span>

                </div>

                <div className={styles.connectionRow}>

                    <AndraIcon
                        name="andre"
                        size={32}
                    />

                    <div>

                        <strong>Andre AI</strong>

                        <span>
                            Personalised running guidance
                        </span>

                    </div>

                    <span className={styles.connectionStatus}>
                        Demo mode
                    </span>

                </div>

            </section>

            <footer className={styles.footer}>
                Your preferences are securely stored with your
                Andra account. Garmin activities are currently
                imported through manual synchronisation.
            </footer>

        </div>
    );
}