"use client";

import{ useActionState } from "react";

import{
    changeTrainingPlan,
} from "./plan-actions";

import type{
    PlanActionState,
} from "./plan-actions";

import styles from "./plan-actions.module.css";

interface PlanActionsProps{
    planId:string;
}

const initialState:PlanActionState={
    status:"idle",
    message:"",
};

export default function PlanActions({
    planId,
}:PlanActionsProps){

    const [state,formAction,isPending]=useActionState(
        changeTrainingPlan,
        initialState
    );

    return (
        <section className={styles.actions}>

            <div className={styles.heading}>

                <h3>Ready to get started?</h3>

                <p>
                    Approve your draft to make it your
                    training plan for the week.
                </p>

            </div>

            <form
                action={formAction}
                className={styles.form}
            >

                <input
                    type="hidden"
                    name="planId"
                    value={planId}
                />

                <button
                    type="submit"
                    name="operation"
                    value="activate"
                    disabled={isPending}
                    className={styles.approveButton}
                >
                    {isPending
                        ?"Updating plan..."
                        :"Approve training plan"}
                </button>

                <button
                    type="submit"
                    name="operation"
                    value="archive"
                    disabled={isPending}
                    className={styles.discardButton}
                    onClick={event=>{

                        const confirmed=window.confirm(
                            "Discard this training draft? "+
                            "Your previous plan will be kept "+
                            "in your training history."
                        );

                        if(!confirmed){
                            event.preventDefault();
                        }

                    }}
                >
                    Discard draft
                </button>

            </form>

            {state.message&&(

                <p
                    role={state.status==="error"
                        ?"alert"
                        :"status"}
                    className={
                        state.status==="error"
                            ?styles.error
                            :styles.success
                    }
                >
                    {state.message}
                </p>

            )}

        </section>
    );
}