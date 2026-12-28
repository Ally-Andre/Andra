export interface GuidanceRun{
    activityId:string;
    startedAt:string;
    distanceM:number|null;
    timerSeconds:number|null;
    zoneStatus:string;
    zoneClassification:string;
    zoneCoverage:number|null;
}

export interface GuidanceInput{
    runs:ReadonlyArray<GuidanceRun>;
    activeWeeks:number;
    historyQuality:string;
    observedEstimateAvailable:boolean;
    calibrationAvailable:boolean;
}

const DAY=86400000;

export function buildWorkoutGuidance(
    input:GuidanceInput,
    now:Date
){
    const end=now.getTime();
    const start=end-28*DAY;
    const unique=new Map<string,GuidanceRun>();

    // Retrieve independent recent activities.
    for(const run of input.runs){
        const date=Date.parse(run.startedAt);
        if(
            run.activityId&&
            Number.isFinite(date)&&
            date>=start&&
            date<=end&&
            !unique.has(run.activityId)
        ){
            unique.set(
                run.activityId,
                run
            );
        }
    }

    const recent=[...unique.values()].sort(
        (a,b)=>
            Date.parse(b.startedAt)-
            Date.parse(a.startedAt)||
            a.activityId.localeCompare(
                b.activityId
            )
    );

    function validZones(run:GuidanceRun){
        return (
            run.zoneStatus==="available"&&
            run.zoneCoverage!==null&&
            Number.isFinite(run.zoneCoverage)&&
            run.zoneCoverage>=0.8&&
            run.zoneCoverage<=1.05
        );
    }

    // Low-zone dominant activities are used
    // as observed pace evidence.
    const low=recent.filter(
        run=>validZones(run)&&
            run.zoneClassification===
                "low_zone_dominant"
    );

    const paces=low.flatMap(run=>{
        const distance=run.distanceM;
        const time=run.timerSeconds;

        if(
            distance===null||
            time===null||
            !Number.isFinite(distance)||
            !Number.isFinite(time)||
            distance<500||
            time<600
        ){
            return [];
        }

        return [
            time/(distance/1000)
        ];
    })
    .filter(
        pace=>Number.isFinite(pace)&&pace>0
    )
    .sort((a,b)=>a-b);

    const mid=Math.floor(
        paces.length/2
    );

    // At least three independent activities
    // are required for a recorded pace reference.
    const paceReference=paces.length>=3?{
        runs:paces.length,
        fastest:Math.round(paces[0]),
        slowest:Math.round(
            paces[paces.length-1]
        ),
        median:Math.round(
            paces.length%2===1
                ?paces[mid]
                :(paces[mid-1]+paces[mid])/2
        ),
    }:null;

    // Assess the evidence for considering
    // future faster workouts.
    const reasons:string[]=[];

    if(
        input.historyQuality!=="established"||
        input.activeWeeks<3
    ){
        reasons.push(
            "More consistent completed-week running history is required."
        );
    }

    if(!paceReference){
        reasons.push(
            "At least three recent low-zone dominant runs with valid distance and duration are required for a recorded pace reference."
        );
    }

    if(!input.observedEstimateAvailable){
        reasons.push(
            "A recent observed performance estimate is unavailable."
        );
    }

    if(!input.calibrationAvailable){
        reasons.push(
            "Stable effort calibration is unavailable."
        );
    }

    if(
        recent.length<3||
        !recent.slice(0,3).every(
            run=>validZones(run)&&
                run.zoneClassification===
                    "low_zone_dominant"
        )
    ){
        reasons.push(
            "The latest three recorded runs do not all have usable low-zone dominant evidence."
        );
    }

    if(
        !recent[0]||
        end-Date.parse(
            recent[0].startedAt
        )>7*DAY
    ){
        reasons.push(
            "Recent running evidence is required."
        );
    }

    return {
        recentRuns:recent.length,
        lowZoneRuns:low.length,
        paceReference,
        fasterWorkoutReview:
            reasons.length===0
                ?"review_available" as const
                :"not_ready" as const,
        reasons,
    };
}