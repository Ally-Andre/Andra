import type{
    DraftTrainingPlan,
    DraftWorkout,
    DraftWorkoutStep,
} from "./generator";


export type StructuredWorkoutType=
    |"easy"
    |"rest"
    |"long"
    |"recovery";


export type StructuredWorkout=
    Omit<DraftWorkout,"workout_type"|"steps">&{
        workout_type:StructuredWorkoutType;

        steps:Array<
            Omit<DraftWorkoutStep,"step_type">&{
                step_type:"easy"|"recovery";
            }
        >;
    };


export type StructuredTrainingPlan=
    Omit<DraftTrainingPlan,"workouts">&{
        workouts:StructuredWorkout[];
    };


export type StructuredGeneratorResult=
    |{
        status:"available";
        plan:StructuredTrainingPlan;
    }
    |{
        status:"review_required";
        reason:string;
    };


// Specialise the existing training schedule
// without increasing weekly volume or frequency.

export function structureTrainingDraft(
    plan:DraftTrainingPlan,
    preferredLongDay:number|null,
    maximumRunDistanceM:number
):StructuredTrainingPlan{

    const workouts:StructuredWorkout[]=
        plan.workouts.map(
            workout=>({
                ...workout,

                steps:workout.steps.map(
                    step=>({...step})
                ),
            })
        );


    const result:StructuredTrainingPlan={

        ...plan,

        runningDays:[...plan.runningDays],

        workouts,

        reasoning:plan.reasoning.filter(
            reason=>reason!==
                "The preferred long-run day has been retained as an easy running day. A dedicated long run has not yet been prescribed."
        ),
    };


    const longIndex=
        preferredLongDay===null
            ?-1
            :preferredLongDay-1;


    const otherIndices=plan.runningDays

        .map(day=>day-1)

        .filter(index=>index!==longIndex);


    // Require enough running days and distance
    // evidence for a dedicated long run.

    if(
        plan.runningDays.length<2||

        preferredLongDay===null||

        !plan.runningDays.includes(
            preferredLongDay
        )||

        !Number.isFinite(maximumRunDistanceM)||

        maximumRunDistanceM<500
    ){

        result.reasoning.push(
            "No dedicated long run is included in this week's schedule."
        );

        return result;

    }


    const distances=workouts.map(
        workout=>workout.planned_distance_m
    );


    // Move at most 200 metres of existing volume.
    // Never increase weekly distance.
    // Never exceed the recorded longest-run limit.

    for(let attempt=0;attempt<2;attempt++){

        const donor=[...otherIndices].sort(
            (a,b)=>distances[b]-distances[a]||a-b
        )[0];


        if(
            distances[longIndex]>
            distances[donor]
        ){

            break;

        }


        if(
            distances[donor]-100<500||

            distances[longIndex]+100>
                maximumRunDistanceM
        ){

            break;

        }


        distances[donor]-=100;

        distances[longIndex]+=100;

    }


    // Retain the original easy schedule if a
    // dedicated long run cannot be allocated.

    if(
        otherIndices.some(
            index=>
                distances[index]>=
                distances[longIndex]
        )
    ){

        result.reasoning.push(
            "A dedicated long run would exceed the available distance allocation, so the easy-run schedule is retained."
        );

        return result;

    }


    // Update distances and corresponding steps.

    for(const index of [
        longIndex,
        ...otherIndices,
    ]){

        workouts[index].planned_distance_m=
            distances[index];

        workouts[index].steps[0].distance_m=
            distances[index];

    }


    // Specialise the preferred long-run day.

    const long=workouts[longIndex];

    long.workout_type="long";

    long.title="Long run";

    long.description=
        "A longer comfortable run within your recorded distance experience.";

    long.steps[0].title=
        "Comfortable endurance running";

    long.steps[0].instructions=
        "Maintain a comfortable conversational effort. Avoid chasing pace and shorten or stop the session if needed.";


    result.name="Structured training";


    result.reasoning.push(
        "Your preferred long-run day is scheduled as the longest comfortable run, without increasing weekly distance."
    );


    // Introduce a recovery workout when the
    // athlete already supports three running days.

    if(plan.runningDays.length===3){

        const recoveryIndex=
            [...otherIndices].sort(
                (a,b)=>distances[a]-distances[b]||

                ((a-longIndex+7)%7)-
                ((b-longIndex+7)%7)
            )[0];


        const recovery=workouts[recoveryIndex];

        recovery.workout_type="recovery";

        recovery.title="Recovery run";

        recovery.description=
            "A shorter relaxed run with no performance target.";

        recovery.steps[0].step_type="recovery";

        recovery.steps[0].title=
            "Relaxed recovery running";

        recovery.steps[0].instructions=
            "Keep the session relaxed. Distance is flexible, and the session may be shortened or skipped if needed.";


        result.reasoning.push(
            "A shorter recovery run is included without increasing running frequency."
        );

    }


    return result;
}