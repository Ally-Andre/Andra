import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import type{
    PerformanceContext,
} from "@/lib/training/automatic-history";

import styles from "./predictions.module.css";


interface PerformanceEvidenceProps{
    performance:PerformanceContext;
}


function formatScore(value:number|null){
    return value!==null && Number.isFinite(value)
        ?value.toFixed(1)
        :"—";
}


function formatDate(value:string){
    const date=new Date(value);

    if(!Number.isFinite(date.getTime())){
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB",{
        day:"numeric",
        month:"short",
        year:"numeric",
        timeZone:"Africa/Johannesburg",
    }).format(date);
}


function formatPace(seconds:number){
    if(!Number.isFinite(seconds)||seconds<=0){
        return "—";
    }

    const total=Math.round(seconds);

    const minutes=Math.floor(total/60);
    const remainder=total%60;

    return `${minutes}:${String(remainder).padStart(2,"0")}/km`;
}


export default function PerformanceEvidence({
    performance,
}:PerformanceEvidenceProps){

    const {
        estimate,
        calibration,
        garminVo2Max,
        garminVo2MaxRecordedAt,
    }=performance;

    const capacityAvailable=
        calibration.status==="available" &&
        calibration.estimatedCapacity!==null;

    const scores=calibration.evidence
        .map(effort=>effort.estimatedCapacity)
        .filter(value=>Number.isFinite(value));

    const scoreRange=scores.length>0
        ?`${Math.min(...scores).toFixed(1)}–${Math.max(...scores).toFixed(1)}`
        :null;

    return (
        <details className={styles.evidence}>

            <summary className={styles.evidenceSummary}>

                <AndraIcon
                    name="progress"
                    size={28}
                />

                <div>

                    <h2>Detailed performance analysis</h2>

                    <p>
                        Fitness metrics and supporting evidence
                    </p>

                </div>

                <span
                    className={styles.chevron}
                    aria-hidden={true}
                />

            </summary>


            <div className={styles.evidenceContent}>

                {/* Fitness measurements */}

                <section className={styles.evidenceSection}>

                    <h3>Fitness measurements</h3>

                    <div className={styles.fitnessList}>

                        <div className={styles.fitnessRow}>

                            <div>

                                <strong>
                                    Garmin VO₂ max
                                </strong>

                                <span>
                                    {garminVo2MaxRecordedAt
                                        ?`Recorded ${formatDate(
                                            garminVo2MaxRecordedAt
                                        )}`
                                        :"Device-reported estimate"}
                                </span>

                            </div>

                            <strong className={styles.fitnessValue}>

                                {formatScore(garminVo2Max)}

                            </strong>

                        </div>

                        <div className={styles.fitnessRow}>

                            <div>

                                <strong>Observed VDOT</strong>

                                <span>
                                    Calculated from sustained efforts
                                </span>

                            </div>

                            <strong className={styles.fitnessValue}>

                                {formatScore(
                                    estimate.observedVdot
                                )}

                            </strong>

                        </div>

                        <div className={styles.fitnessRow}>

                            <div>

                                <strong>
                                    Experimental capacity proxy
                                </strong>

                                <span>
                                    {capacityAvailable
                                        ?"Heart-rate and speed analysis"
                                        :"Insufficient stable effort data"}
                                </span>

                            </div>

                            <strong className={styles.fitnessValue}>

                                {capacityAvailable
                                    ?formatScore(
                                        calibration.estimatedCapacity
                                    )
                                    :"—"}

                            </strong>

                        </div>

                    </div>

                    <p className={styles.description}>
                        These are separate measurements and are
                        not directly interchangeable.
                        Only observed VDOT currently contributes
                        to the displayed race equivalents.
                    </p>

                </section>


                {/* Calibration quality */}

                <section className={styles.evidenceSection}>

                    <h3>Heart-rate calibration</h3>

                    <div className={styles.evidenceStats}>

                        <div className={styles.metric}>

                            <strong>
                                {calibration.qualifyingActivities}
                                /{calibration.activitiesAnalysed}
                            </strong>

                            <span>Qualifying runs</span>

                        </div>

                        <div className={styles.metric}>

                            <strong>
                                {capacityAvailable
                                    ?scoreRange??"—"
                                    :"—"}
                            </strong>

                            <span>Observed capacity range</span>

                        </div>

                    </div>

                    <p className={styles.description}>

                        {capacityAvailable
                            ?"Stable running efforts were identified for experimental heart-rate calibration."
                            :"More independent stable running efforts are required before capacity can be estimated."}

                        {" "}The experimental capacity estimate
                        does not currently adjust race equivalents.

                    </p>

                </section>


                {/* Evidence used for performance estimate */}

                <section className={styles.evidenceSection}>

                    <h3>Supporting running efforts</h3>

                    <div className={styles.evidenceStats}>

                        <div className={styles.metric}>

                            <strong>
                                {estimate.activitiesAnalysed}
                            </strong>

                            <span>Runs analysed</span>

                        </div>

                        <div className={styles.metric}>

                            <strong>
                                {estimate.qualifyingActivities}
                            </strong>

                            <span>Qualifying runs</span>

                        </div>

                        <div className={styles.metric}>

                            <strong>
                                {estimate.evidence.length}
                            </strong>

                            <span>Contributing runs</span>

                        </div>

                    </div>

                    {estimate.evidence.length>0?(
                        <div className={styles.effortList}>

                            {estimate.evidence.map(effort=>(
                                <Link
                                    key={effort.activityId}
                                    href={`/activities/${effort.activityId}`}
                                    className={styles.effortRow}
                                >

                                    <div className={styles.rowInfo}>

                                        <strong>
                                            {effort.activityName}
                                        </strong>

                                        <span>
                                            {formatDate(
                                                effort.startedAt
                                            )}
                                            {" · "}
                                            {effort.durationSeconds/60}
                                            {" min effort"}
                                        </span>

                                        <span>
                                            {(effort.distanceM/1000).toFixed(2)}
                                            {" km · "}

                                            {effort.averageHeartRate!==null
                                                ?`${Math.round(
                                                    effort.averageHeartRate
                                                )} bpm`
                                                :"HR unavailable"}
                                        </span>

                                    </div>

                                    <div className={styles.effortPace}>

                                        <strong>
                                            {formatPace(
                                                effort.paceSecondsPerKm
                                            )}
                                        </strong>

                                        <span>View run →</span>

                                    </div>

                                </Link>
                            ))}

                        </div>
                    ):(
                        <p className={styles.description}>
                            No qualifying sustained running
                            efforts are currently available.
                        </p>
                    )}

                </section>

            </div>

        </details>
    );
}