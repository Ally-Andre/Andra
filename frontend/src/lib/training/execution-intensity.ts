import type{
    IntensityAnalysis,
} from "./intensity";


export type IntensityReviewStatus=
    |"low_zone_observation"
    |"review_recommended"
    |"recorded_only"
    |"insufficient_data";


export interface WorkoutIntensityReview{
    status:IntensityReviewStatus;
    message:string;
}


export function reviewWorkoutIntensity(
    workoutType:string,
    analysis:IntensityAnalysis
):WorkoutIntensityReview{

    // Never interpret intensity from insufficient
    // or inconsistent measurements.

    if(analysis.status!=="available"){

        return{
            status:"insufficient_data",

            message:analysis.message,
        };
    }


    const lowIntensityWorkout=
        workoutType==="easy" ||
        workoutType==="recovery";


    // Only evaluate the relationship between
    // observed zones and intended easy running.

    if(lowIntensityWorkout){

        if(
            analysis.classification==="low_zone_dominant"
        ){

            return{
                status:"low_zone_observation",

                message:
                    "Recorded heart rate was predominantly "+
                    "in the lower zones.",
            };

        }

        if(
            analysis.classification==="high_zone_dominant"
        ){

            return{
                status:"review_recommended",

                message:
                    "This workout was intended to be easy, "+
                    "but recorded heart rate was predominantly "+
                    "in the higher zones. Review the intended "+
                    "effort and recorded heart rate settings.",
            };

        }

        return{
            status:"recorded_only",

            message:
                "The recorded zone distribution does not "+
                "establish whether the intended easy "+
                "effort was achieved.",
        };
    }


    // Other workout types require individual
    // targets and workout structure analysis.

    return{
        status:"recorded_only",

        message:
            "Intensity has been recorded. "+
            "Workout-specific intensity adherence "+
            "has not yet been assessed.",
    };
}