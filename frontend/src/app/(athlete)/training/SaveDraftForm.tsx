"use client";

import{ useActionState } from "react";

import{
    saveTrainingDraft,
} from "./actions";

import type{
    SaveDraftState,
} from "./actions";

import styles from "./draft-preview.module.css";


interface SaveDraftFormProps{
    signature:string;
}


const initialState:SaveDraftState={
    status:"idle",
    message:"",
};


export default function SaveDraftForm({
    signature,
}:SaveDraftFormProps){

    const[
        state,
        formAction,
        pending,
    ]=useActionState(
        saveTrainingDraft,
        initialState
    );

    return (
        <form
            action={formAction}
            className={styles.saveForm}
        >

            <input
                type="hidden"
                name="signature"
                value={signature}
            />

            <button
                type="submit"
                className={styles.saveButton}
                disabled={
                    pending ||
                    state.status==="success"
                }
            >
                {pending
                    ?"Saving your draft..."
                    :state.status==="success"
                        ?"Draft saved"
                        :"Save training draft"}
            </button>

            {state.message&&(
                <p
                    className={
                        state.status==="error"
                            ?styles.saveError
                            :styles.saveSuccess
                    }
                    role={
                        state.status==="error"
                            ?"alert"
                            :"status"
                    }
                >
                    {state.message}
                </p>
            )}

        </form>
    );
}