import type{
    PerformanceBenchmark,
} from "./performance";


// Initial model applicability limits

const minimumVdot=15;

const maximumVdot=85;


// Daniels-Gilbert performance model
// Distance in metres, duration in seconds

function calculateModelScore(
    distanceM:number,
    durationSeconds:number
):number|null{
    if(
        !Number.isFinite(distanceM)||
        !Number.isFinite(durationSeconds)||
        distanceM<=0||
        durationSeconds<=0
    ){
        return null;
    }

    const minutes=durationSeconds/60;

    const velocity=distanceM/minutes;


    // Estimated oxygen demand

    const oxygenDemand=
        -4.60+
        0.182258*velocity+
        0.000104*velocity**2;


    // Sustainable fraction over the race duration

    const sustainableFraction=
        0.8+
        0.1894393*Math.exp(-0.012778*minutes)+
        0.2989558*Math.exp(-0.1932605*minutes);


    const score=oxygenDemand/sustainableFraction;

    return Number.isFinite(score)
        ?score
        :null;
}


// Estimate VDOT from a measured performance

export function calculateVdot(
    distanceM:number,
    durationSeconds:number
):number|null{
    const score=calculateModelScore(
        distanceM,
        durationSeconds
    );

    if(
        score===null||
        score<minimumVdot||
        score>maximumVdot
    ){
        return null;
    }

    return score;
}


// Estimate an equivalent race time
// using numerical bisection

export function predictRaceTime(
    distanceM:number,
    vdot:number
):number|null{
    if(
        !Number.isFinite(distanceM)||
        !Number.isFinite(vdot)||
        distanceM<5000||
        distanceM>42195||
        vdot<minimumVdot||
        vdot>maximumVdot
    ){
        return null;
    }


    // Initial duration search boundaries

    let lower=distanceM/8;

    let upper=distanceM;

    const lowerScore=calculateModelScore(
        distanceM,
        lower
    );

    const upperScore=calculateModelScore(
        distanceM,
        upper
    );

    if(
        lowerScore===null||
        upperScore===null||
        lowerScore<vdot||
        upperScore>vdot
    ){
        return null;
    }


    // Find duration corresponding to the VDOT

    for(let iteration=0;iteration<60;iteration++){
        const midpoint=(lower+upper)/2;

        const score=calculateModelScore(
            distanceM,
            midpoint
        );

        if(score===null){
            return null;
        }

        if(score>vdot){
            lower=midpoint;
        }
        else{
            upper=midpoint;
        }
    }

    return Math.round(
        (lower+upper)/2
    );
}


// Calculate race pace from a predicted duration

export function calculateRacePace(
    distanceM:number,
    durationSeconds:number
):number|null{
    if(
        !Number.isFinite(distanceM)||
        !Number.isFinite(durationSeconds)||
        distanceM<=0||
        durationSeconds<=0
    ){
        return null;
    }

    return durationSeconds/(distanceM/1000);
}


// Estimate performance-based fitness
// from an athlete-selected benchmark

export function estimateFitness(
    benchmark:PerformanceBenchmark
){
    const vdot=calculateVdot(
        benchmark.distanceM,
        benchmark.elapsedSeconds
    );

    if(vdot===null){
        return null;
    }

    return {
        vdot,

        benchmarkId:benchmark.activityId,

        benchmarkDate:benchmark.startedAt,

        benchmarkDistanceM:benchmark.distanceM,

        benchmarkTimeSeconds:benchmark.elapsedSeconds,

        model:"daniels-gilbert-v1" as const,
    };
}