"use client";

import{ useActionState } from "react";

import{
    finaliseTrainingWeek,
} from "./finalisation-actions";

import type{
    FinalisationActionState,
} from "./finalisation-actions";

import styles from "./finalisation.module.css";


interface OutstandingWorkout{
    id:string;
    title:string;
    date:string;
    distanceM:number|null;
}


interface UnmatchedActivity{
    id:string;
    name:string;
    startedAt:string;
    distanceM:number|null;
}


interface FinalisationFormProps{
    planId:string;
    outstandingWorkouts:OutstandingWorkout[];
    unmatchedActivities:UnmatchedActivity[];
}


const initialState:FinalisationActionState={
    status:"idle",
    message:"",
};


function formatDistance(metres:number|null){

    if(
        metres===null ||
        !Number.isFinite(metres) ||
        metres<0
    ){

        return "Distance unavailable";

    }

    return `${(metres/1000).toFixed(1)} km`;
}


function formatWorkoutDate(date:string){

    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            weekday:"short",
            day:"numeric",
            month:"short",
            timeZone:"UTC",
        }
    ).format(
        new Date(`${date}T00:00:00Z`)
    );
}


function formatActivityDate(date:string){

    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            weekday:"short",
            day:"numeric",
            month:"short",
            timeZone:"Africa/Johannesburg",
        }
    ).format(
        new Date(date)
    );
}


export default function FinalisationForm({
    planId,
    outstandingWorkouts,
    unmatchedActivities,
}:FinalisationFormProps){

    const[state,formAction,pending]=useActionState(

        finaliseTrainingWeek,

        initialState

    );


    if(state.status==="success"){

        return (

            <section className={styles.section}>

                <div
                    className={styles.successMessage}
                    role="status"
                >

                    <strong>

                        Training week completed

                    </strong>

                    <p>{state.message}</p>

                </div>

            </section>

        );

    }


    return (

        <section className={styles.section}>

            <header className={styles.header}>

                <h2>Finalise training week</h2>

                <p>

                    Review the remaining workouts and
                    recorded runs before completing
                    your training week.

                </p>

            </header>


            <form
                action={formAction}
                className={styles.form}
            >

                <input
                    type="hidden"
                    name="planId"
                    value={planId}
                />


                <div className={styles.metrics}>

                    <div className={styles.metric}>

                        <strong>

                            {outstandingWorkouts.length}

                        </strong>

                        <span>

                            Outstanding workouts

                        </span>

                    </div>


                    <div className={styles.metric}>

                        <strong>

                            {unmatchedActivities.length}

                        </strong>

                        <span>

                            Unmatched runs

                        </span>

                    </div>

                </div>


                <fieldset
                    className={styles.fieldset}
                    disabled={pending}
                >

                    <legend>

                        Outstanding workouts

                    </legend>


                    {outstandingWorkouts.length===0?(

                        <p className={styles.empty}>

                            No outstanding workouts.

                        </p>

                    ):(

                        <>

                            <p className={styles.help}>

                                Confirm any workouts that
                                were not completed. If you
                                completed a workout, match
                                its recorded activity first.

                            </p>


                            <div className={styles.items}>

                                {outstandingWorkouts.map(
                                    workout=>(

                                        <label
                                            key={workout.id}
                                            className={
                                                styles.reviewItem
                                            }
                                        >

                                            <input

                                                type="checkbox"

                                                name="skippedWorkoutIds"

                                                value={workout.id}

                                                required

                                            />


                                            <div
                                                className={
                                                    styles.itemContent
                                                }
                                            >

                                                <strong>

                                                    {workout.title}

                                                </strong>

                                                <span>

                                                    {formatWorkoutDate(
                                                        workout.date
                                                    )}

                                                    {" · "}

                                                    {formatDistance(
                                                        workout.distanceM
                                                    )}

                                                </span>

                                                <span
                                                    className={
                                                        styles.itemAction
                                                    }
                                                >

                                                    Mark as skipped

                                                </span>

                                            </div>

                                        </label>

                                    )
                                )}

                            </div>

                        </>

                    )}

                </fieldset>


                <fieldset
                    className={styles.fieldset}
                    disabled={pending}
                >

                    <legend>

                        Unmatched running activities

                    </legend>


                    {unmatchedActivities.length===0?(

                        <p className={styles.empty}>

                            No unmatched running activities.

                        </p>

                    ):(

                        <>

                            <p className={styles.help}>

                                These runs are not confirmed
                                against a workout in this
                                training plan. They will
                                remain in your activity
                                history.

                            </p>


                            <div className={styles.items}>

                                {unmatchedActivities.map(
                                    activity=>(

                                        <label
                                            key={activity.id}
                                            className={
                                                styles.reviewItem
                                            }
                                        >

                                            <input

                                                type="checkbox"

                                                name="acknowledgedActivityIds"

                                                value={activity.id}

                                                required

                                            />


                                            <div
                                                className={
                                                    styles.itemContent
                                                }
                                            >

                                                <strong>

                                                    {activity.name}

                                                </strong>

                                                <span>

                                                    {formatActivityDate(
                                                        activity.startedAt
                                                    )}

                                                    {" · "}

                                                    {formatDistance(
                                                        activity.distanceM
                                                    )}

                                                </span>

                                                <span
                                                    className={
                                                        styles.itemAction
                                                    }
                                                >

                                                    Acknowledge activity

                                                </span>

                                            </div>

                                        </label>

                                    )
                                )}

                            </div>

                        </>

                    )}

                </fieldset>


                <div className={styles.confirmation}>

                    <label>

                        <input

                            type="checkbox"

                            name="confirmFinalisation"

                            value="yes"

                            required

                            disabled={pending}

                        />

                        <span>

                            I have reviewed this training
                            week and understand that its
                            workout associations will become
                            read-only.

                        </span>

                    </label>

                </div>


                {state.status==="error"&&(

                    <div
                        className={styles.errorMessage}
                        role="alert"
                    >

                        {state.message}

                    </div>

                )}


                <button

                    type="submit"

                    className={styles.finaliseButton}

                    disabled={pending}

                >

                    {pending

                        ?"Finalising training week..."

                        :"Finalise training week →"}

                </button>


                <p className={styles.note}>

                    Your recorded runs will be preserved.
                    Rest days will remain unchanged.

                </p>

            </form>

        </section>

    );
}