import{
    reviewWorkoutIntensity,
} from "@/lib/training/execution-intensity";

import type{
    IntensityAnalysis,
} from "@/lib/training/intensity";

import styles from "./workout-intensity.module.css";


interface WorkoutIntensityProps{
    workoutType:string;
    analysis:IntensityAnalysis;
}


const classificationLabels={
    low_zone_dominant:"Low-zone dominant",
    middle_zone_dominant:"Middle-zone dominant",
    high_zone_dominant:"High-zone dominant",
    mixed:"Mixed intensity",
    unknown:"Unavailable",
};


function percentage(value:number|null){

    if(value===null){
        return "—";
    }

    return `${Math.round(value*100)}%`;
}


export default function WorkoutIntensity({
    workoutType,
    analysis,
}:WorkoutIntensityProps){

    const review=reviewWorkoutIntensity(
        workoutType,
        analysis
    );


    if(analysis.status!=="available"){

        return (
            <div className={styles.intensity}>

                <h4>Recorded intensity</h4>

                <p className={styles.message}>
                    {analysis.message}
                </p>

            </div>
        );

    }


    const zones=[
        {
            label:"Zones 1–2",
            value:analysis.lowZoneFraction,
            className:styles.low,
        },
        {
            label:"Zone 3",
            value:analysis.middleZoneFraction,
            className:styles.middle,
        },
        {
            label:"Zones 4–5",
            value:analysis.highZoneFraction,
            className:styles.high,
        },
    ];


    return (
        <div className={styles.intensity}>

            <div className={styles.heading}>

                <h4>Recorded intensity</h4>

                <span>
                    {classificationLabels[
                        analysis.classification
                    ]}
                </span>

            </div>


            <div
                className={styles.bar}
                aria-hidden={true}
            >

                {zones.map(zone=>(

                    <div
                        key={zone.label}
                        className={zone.className}
                        style={{
                            width:`${(zone.value??0)*100}%`,
                        }}
                    />

                ))}

            </div>


            <div className={styles.legend}>

                {zones.map(zone=>(

                    <div key={zone.label}>

                        <span>{zone.label}</span>

                        <strong>
                            {percentage(zone.value)}
                        </strong>

                    </div>

                ))}

            </div>


            <div className={styles.coverage}>
                Recorded zone coverage:
                {" "}
                {percentage(analysis.zoneCoverage)}
            </div>


            <div
                className={
                    review.status==="review_recommended"
                        ?styles.review
                        :styles.observation
                }
            >

                {review.status==="review_recommended"&&(

                    <strong>
                        Effort review recommended
                    </strong>

                )}

                <p>{review.message}</p>

            </div>

        </div>
    );
}