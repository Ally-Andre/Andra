import{
    matchTrainingWorkouts,
    assessWorkoutDistance,
} from "./matching";

import type{
    MatchingPlan,
    MatchingActivity,
    MatchingResult,
    WorkoutMatch,
} from "./matching";


export interface ConfirmedWorkoutMatch{
    id:string;
    planned_workout_id:string;
    activity_id:string;
}


export function resolveTrainingMatches(
    plan:MatchingPlan,
    activities:MatchingActivity[],
    confirmedMatches:ConfirmedWorkoutMatch[],
    now:Date=new Date()
):MatchingResult{


    // Index permanent associations.

    const matchesByWorkout=
        new Map<string,ConfirmedWorkoutMatch>();

    const assignedActivityIds=
        new Set<string>();

    for(const match of confirmedMatches){

        if(
            matchesByWorkout.has(
                match.planned_workout_id
            ) ||
            assignedActivityIds.has(
                match.activity_id
            )
        ){
            throw new Error(
                "Conflicting confirmed workout associations."
            );
        }

        matchesByWorkout.set(
            match.planned_workout_id,
            match
        );

        assignedActivityIds.add(
            match.activity_id
        );
    }


    // Assigned activities cannot become
    // candidates for other workouts.

    const availableActivities=activities.filter(
        activity=>!assignedActivityIds.has(
            activity.id
        )
    );


    // Calculate provisional matches.

    const result=matchTrainingWorkouts(
        plan,
        availableActivities,
        now
    );


    // Index activity measurements.

    const activitiesById=new Map(
        activities.map(
            activity=>[activity.id,activity]
        )
    );


    // Permanent associations take precedence.

    const workouts=result.workouts.map(
        (item):WorkoutMatch=>{

            const confirmed=matchesByWorkout.get(
                item.workout.id
            );

            if(!confirmed){
                return item;
            }

            if(item.workout.status!=="completed"){

                throw new Error(
                    "Confirmed workout status is inconsistent."
                );

            }

            const activity=activitiesById.get(
                confirmed.activity_id
            )??null;

            return{

                ...item,

                status:"confirmed",

                confirmedActivityId:
                    confirmed.activity_id,

                confirmedMatchId:
                    confirmed.id,

                activity,

                candidates:[],

                distance:

                    activity

                        ?assessWorkoutDistance(
                            item.workout.planned_distance_m,
                            activity.distance_m
                        )

                        :null,

            };
        }
    );


    return{
        ...result,
        workouts,
    };
}