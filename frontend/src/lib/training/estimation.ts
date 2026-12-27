import type{
    SustainedEffort,
} from "./efforts";


export interface ActivityEvidence{
    activityId:string;

    activityName:string;

    startedAt:string;

    efforts:SustainedEffort[];
}


export interface ScoredEvidence{
    activityId:string;

    activityName:string;

    startedAt:string;

    durationSeconds:number;

    distanceM:number;

    paceSecondsPerKm:number;

    averageHeartRate:number|null;

    heartRateCoverage:number;

    performanceScore:number;
}


export interface AutomaticEstimate{
    asOf:string;

    status:
        | "available"
        | "insufficient_data";

    observedVdot:number|null;

    activitiesAnalysed:number;

    qualifyingActivities:number;

    evidence:ScoredEvidence[];

    message:string;
}


type ScoreCalculator=(
    distanceM:number,
    durationSeconds:number
)=>number|null;


const dayMs=24*60*60*1000;

const recentWindowDays=28;

const minimumIndependentActivities=3;

const supportedDurations=new Set([
    600,
    1200,
    1800,
]);


// Calculate a representative observed performance
// score for a single recorded activity

function scoreActivity(
    activity:ActivityEvidence,
    calculateScore:ScoreCalculator
):ScoredEvidence|null{
    const candidates:ScoredEvidence[]=[];


    for(const effort of activity.efforts){
        if(
            !supportedDurations.has(
                effort.durationSeconds
            )||
            !Number.isFinite(effort.distanceM)||
            effort.distanceM<=0||
            !Number.isFinite(effort.paceSecondsPerKm)||
            effort.paceSecondsPerKm<=0
        ){
            continue;
        }


        const score=calculateScore(
            effort.distanceM,
            effort.durationSeconds
        );

        if(
            score===null||
            !Number.isFinite(score)||
            score<=0
        ){
            continue;
        }


        candidates.push({
            activityId:activity.activityId,

            activityName:activity.activityName,

            startedAt:activity.startedAt,

            durationSeconds:effort.durationSeconds,

            distanceM:effort.distanceM,

            paceSecondsPerKm:effort.paceSecondsPerKm,

            averageHeartRate:effort.averageHeartRate,

            heartRateCoverage:effort.heartRateCoverage,

            performanceScore:score,
        });
    }


    // One activity contributes at most one score

    candidates.sort(
        (a,b)=>
            b.performanceScore-a.performanceScore||
            b.durationSeconds-a.durationSeconds
    );

    return candidates[0]??null;
}


// Build an automatic observed-performance estimate

export function buildAutomaticEstimate(
    activities:ActivityEvidence[],
    calculateScore:ScoreCalculator,
    now:Date=new Date()
):AutomaticEstimate{
    const nowTimestamp=now.getTime();

    if(!Number.isFinite(nowTimestamp)){
        throw new Error(
            "Invalid fitness estimation date."
        );
    }


    const cutoff=
        nowTimestamp-recentWindowDays*dayMs;

    const processedIds=new Set<string>();

    const scoredActivities:ScoredEvidence[]=[];

    let activitiesAnalysed=0;


    for(const activity of activities){
        if(processedIds.has(activity.activityId)){
            continue;
        }

        const timestamp=Date.parse(
            activity.startedAt
        );

        if(
            !Number.isFinite(timestamp)||
            timestamp<cutoff||
            timestamp>nowTimestamp
        ){
            continue;
        }

        processedIds.add(activity.activityId);

        activitiesAnalysed++;


        const score=scoreActivity(
            activity,
            calculateScore
        );

        if(score){
            scoredActivities.push(score);
        }
    }


    // Rank observed activity performance

    scoredActivities.sort(
        (a,b)=>
            b.performanceScore-a.performanceScore||
            Date.parse(b.startedAt)-
                Date.parse(a.startedAt)||
            a.activityId.localeCompare(b.activityId)
    );

    const evidence=scoredActivities.slice(
        0,
        minimumIndependentActivities
    );


    // Do not fabricate an estimate from
    // insufficient independent activity evidence

    if(
        evidence.length<
        minimumIndependentActivities
    ){
        return {
            asOf:now.toISOString(),

            status:"insufficient_data",

            observedVdot:null,

            activitiesAnalysed,

            qualifyingActivities:
                scoredActivities.length,

            evidence,

            message:
                "Insufficient recent sustained activity evidence.",
        };
    }


    // Median of the three strongest independent
    // activity scores reduces dependence on
    // one unusually fast recorded effort

    const observedVdot=
        evidence[1].performanceScore;


    return {
        asOf:now.toISOString(),

        status:"available",

        observedVdot,

        activitiesAnalysed,

        qualifyingActivities:
            scoredActivities.length,

        evidence,

        message:
            "Observed performance equivalent calculated from recent sustained running efforts.",
    };
}