import{
    getTrainingWeekData,
} from "@/lib/training/matching-history";

import type{
    MatchingPlan,
} from "@/lib/training/matching";

import FinalisationForm from "./FinalisationForm";

import styles from "./finalisation.module.css";


interface FinaliseTrainingWeekProps{
    plan:MatchingPlan;
}


// Retrieve and validate the information required
// to finalise a historical training week.

async function loadFinalisationReview(
    plan:MatchingPlan,
    now:Date=new Date()
){

    if(plan.status!=="active"){

        return{
            status:"not_eligible" as const,
        };

    }


    const today=new Date(

        now.getTime()+2*60*60*1000

    ).toISOString().slice(0,10);


    if(plan.end_date>=today){

        return{
            status:"not_eligible" as const,
        };

    }


    try{

        const{
            activities,
            confirmedMatches,
        }=await getTrainingWeekData(
            plan,
            now
        );


        // Identify workouts belonging to this plan.

        const workoutIds=new Set(

            plan.workouts.map(
                workout=>workout.id
            )

        );


        // Retrieve associations belonging
        // to the selected training week.

        const planMatches=confirmedMatches.filter(

            match=>workoutIds.has(
                match.planned_workout_id
            )

        );


        const matchedWorkoutIds=new Set(

            planMatches.map(
                match=>match.planned_workout_id
            )

        );


        const matchedActivityIds=new Set(

            planMatches.map(
                match=>match.activity_id
            )

        );


        // Completed workouts require confirmed
        // activity associations.

        const incompleteWorkouts=plan.workouts.filter(

            workout=>

                workout.workout_type!=="rest" &&

                workout.status==="completed" &&

                !matchedWorkoutIds.has(
                    workout.id
                )

        );


        // Verify existing activity associations.

        const workoutsById=new Map(

            plan.workouts.map(
                workout=>[workout.id,workout]
            )

        );


        const activitiesById=new Map(

            activities.map(
                activity=>[activity.id,activity]
            )

        );


        const inconsistentMatches=planMatches.some(

            match=>{

                const workout=workoutsById.get(
                    match.planned_workout_id
                );


                const activity=activitiesById.get(
                    match.activity_id
                );


                if(
                    !workout ||
                    !activity ||
                    workout.workout_type==="rest" ||
                    workout.status!=="completed"
                ){

                    return true;

                }


                const activityTimestamp=new Date(
                    activity.started_at
                ).getTime();


                if(!Number.isFinite(activityTimestamp)){

                    return true;

                }


                const activityDate=new Date(

                    activityTimestamp+2*60*60*1000

                ).toISOString().slice(0,10);


                return(

                    activityDate!==workout.scheduled_date ||

                    (

                        (activity.distance_m??0)<=0 &&

                        (activity.timer_time_seconds??0)<=0

                    )

                );

            }

        );


        if(
            incompleteWorkouts.length>0 ||
            inconsistentMatches
        ){

            return{
                status:"review_required" as const,
            };

        }


        // Identify scheduled workouts that require
        // explicit acknowledgement before being skipped.

        const outstandingWorkouts=plan.workouts

            .filter(

                workout=>

                    workout.workout_type!=="rest" &&

                    workout.status==="scheduled"

            )

            .map(workout=>({

                id:workout.id,

                title:workout.title,

                date:workout.scheduled_date,

                distanceM:workout.planned_distance_m,

            }))

            .sort(

                (first,second)=>

                    first.date.localeCompare(
                        second.date
                    )

            );


        // Identify recorded runs without a confirmed
        // association to this training plan.

        const unmatchedActivities=activities

            .filter(

                activity=>!matchedActivityIds.has(
                    activity.id
                )

            )

            .map(activity=>({

                id:activity.id,

                name:activity.name,

                startedAt:activity.started_at,

                distanceM:activity.distance_m,

            }));


        // Reset form state when outstanding
        // review evidence changes.

        const formKey=[

            plan.id,

            ...outstandingWorkouts.map(
                workout=>workout.id
            ),

            ...unmatchedActivities.map(
                activity=>activity.id
            ),

        ].join(":");


        return{

            status:"ready" as const,

            outstandingWorkouts,

            unmatchedActivities,

            formKey,

        };

    }catch(error){

        console.error(
            "Unable to retrieve finalisation evidence:",
            error
        );


        return{
            status:"unavailable" as const,
        };

    }
}


// Render the finalisation review.
// All data retrieval and error handling occurs
// before constructing JSX.

export default async function FinaliseTrainingWeek({
    plan,
}:FinaliseTrainingWeekProps){

    const review=await loadFinalisationReview(
        plan
    );


    if(review.status==="not_eligible"){

        return null;

    }


    if(review.status==="unavailable"){

        return(

            <section className={styles.section}>

                <h2>Finalise training week</h2>

                <p
                    className={styles.warning}
                    role="alert"
                >

                    Unable to retrieve the information
                    required to finalise this week.
                    Please try again.

                </p>

            </section>

        );

    }


    if(review.status==="review_required"){

        return(

            <section className={styles.section}>

                <h2>Finalise training week</h2>

                <div
                    className={styles.warning}
                    role="alert"
                >

                    <strong>

                        Review required

                    </strong>

                    <p>

                        Some completed workouts or
                        activity associations require
                        correction before this week
                        can be finalised.

                    </p>

                </div>

            </section>

        );

    }


    return(

        <FinalisationForm

            key={review.formKey}

            planId={plan.id}

            outstandingWorkouts={
                review.outstandingWorkouts
            }

            unmatchedActivities={
                review.unmatchedActivities
            }

        />

    );
}