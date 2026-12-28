"use client";

import{ useActionState } from "react";

import{
    updateWorkoutMatch,
} from "./workout-match-actions";

import type{
    WorkoutMatchActionState,
} from "./workout-match-actions";

import styles from "./workout-match-form.module.css";


interface WorkoutMatchFormProps{
    workoutId:string;
    activityId:string;
    operation:"confirm"|"undo";
}


const initialState:WorkoutMatchActionState={
    status:"idle",
    message:"",
};


export default function WorkoutMatchForm({
    workoutId,
    activityId,
    operation,
}:WorkoutMatchFormProps){

    const [state,formAction,isPending]=useActionState(
        updateWorkoutMatch,
        initialState
    );


    const isUndo=operation==="undo";


    return (
        <form
            action={formAction}
            className={styles.form}
        >

            <input
                type="hidden"
                name="workoutId"
                value={workoutId}
            />

            <input
                type="hidden"
                name="activityId"
                value={activityId}
            />

            <input
                type="hidden"
                name="operation"
                value={operation}
            />


            <button
                type="submit"
                disabled={isPending}

                className={
                    isUndo
                        ?styles.undoButton
                        :styles.confirmButton
                }

                onClick={event=>{

                    if(!isUndo){
                        return;
                    }

                    const confirmed=window.confirm(

                        "Undo this workout match? "+
                        "The recorded run will be kept, "+
                        "and the workout will return "+
                        "to its scheduled status."

                    );

                    if(!confirmed){

                        event.preventDefault();

                    }

                }}
            >

                {isPending

                    ?isUndo

                        ?"Removing match..."

                        :"Confirming match..."

                    :isUndo

                        ?"Undo workout match"

                        :"Confirm workout match"

                }

            </button>


            {state.message&&(

                <p
                    role={
                        state.status==="error"
                            ?"alert"
                            :"status"
                    }

                    className={
                        state.status==="error"
                            ?styles.error
                            :styles.success
                    }
                >

                    {state.message}

                </p>

            )}

        </form>
    );
}