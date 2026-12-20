export type ActivityType=
    |"Easy"
    |"Intervals"
    |"Tempo"
    |"Long run";

export type ActivityFilter="All"|ActivityType;

export interface Lap{
    name:string;
    distance:number;
    duration:number;
}

export interface Activity{
    id:number;
    name:string;
    date:string;
    type:ActivityType;
    heartRate:number;
    laps:Lap[];
}

function makeLap(
    name:string,
    distance:number,
    pace:number
):Lap{
    return {
        name,
        distance,
        duration:Math.round(distance*pace),
    };
}

function makeKmLaps(
    paces:number[],
    lastDistance=1
):Lap[]{
    return paces.map((pace,index)=>makeLap(
        `Kilometre ${index+1}`,
        index===paces.length-1?lastDistance:1,
        pace
    ));
}

const intervalLaps:Lap[]=[
    makeLap("Warm-up",1.3,366),
];

[270,264,278,249,275,271].forEach((pace,index)=>{
    intervalLaps.push(
        makeLap(`Interval ${index+1}`,0.8,pace)
    );

    if(index<5){
        intervalLaps.push(
            makeLap(`Recovery ${index+1}`,0.2,385)
        );
    }
});

intervalLaps.push(
    makeLap("Cool-down",1,365)
);

export const activities:Activity[]=[
    {
        id:1,
        name:"Weekend long run",
        date:"Sat, 19 Dec",
        type:"Long run",
        heartRate:148,
        laps:makeKmLaps(
            [355,350,345,348,344,351,347,349,342,349,348],
            0.7
        ),
    },
    {
        id:2,
        name:"Tempo session",
        date:"Thu, 17 Dec",
        type:"Tempo",
        heartRate:158,
        laps:makeKmLaps(
            [350,330,301,303,304,310,332,308],
            0.4
        ),
    },
    {
        id:3,
        name:"800 m intervals",
        date:"Tue, 15 Dec",
        type:"Intervals",
        heartRate:162,
        laps:intervalLaps,
    },
    {
        id:4,
        name:"Easy morning run",
        date:"Mon, 14 Dec",
        type:"Easy",
        heartRate:142,
        laps:makeKmLaps(
            [371,368,365,366,372,366,370],
            0.2
        ),
    },
];

export const filters:ActivityFilter[]=[
    "All",
    "Easy",
    "Intervals",
    "Tempo",
    "Long run",
];

export function formatTime(seconds:number){
    const rounded=Math.round(seconds);
    const hours=Math.floor(rounded/3600);
    const minutes=Math.floor((rounded%3600)/60);
    const remainder=rounded%60;

    const formattedSeconds=String(remainder).padStart(2,"0");

    if(hours>0){
        return `${hours}:${String(minutes).padStart(2,"0")}:${formattedSeconds}`;
    }

    return `${minutes}:${formattedSeconds}`;
}

export function getMetrics(activity:Activity){
    const distance=activity.laps.reduce(
        (total,lap)=>total+lap.distance,0
    );

    const duration=activity.laps.reduce(
        (total,lap)=>total+lap.duration,0
    );

    return {
        distance,
        duration,
        pace:distance>0?duration/distance:0,
    };
}

export function average(values:number[]){
    if(values.length===0){
        return 0;
    }

    return Math.round(
        values.reduce((total,value)=>total+value,0)/
        values.length
    );
}

/* Temporary simulated sensor data */

export function getDemoSamples(activity:Activity){
    return activity.laps.map((lap,index)=>{
        const pace=Math.round(lap.duration/lap.distance);

        return {
            pace,
            heartRate:Math.round(
                activity.heartRate+
                (320-pace)*0.12+
                Math.sin(index*0.8)*4
            ),
            elevation:Math.round(
                1340+
                Math.sin(index*0.3)*30+
                Math.sin(index*1.2)*8
            ),
            cadence:Math.round(
                174+
                (320-pace)*0.08+
                Math.sin(index*1.2)*3
            ),
            power:Math.round(
                250+
                (320-pace)*0.5+
                Math.sin(index*0.8)*15
            ),
        };
    });
}