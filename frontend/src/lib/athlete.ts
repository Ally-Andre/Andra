export const days=[
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
] as const;

export type Day=typeof days[number];

export const dayNumbers:Record<Day,number>={
    Mon:1,
    Tue:2,
    Wed:3,
    Thu:4,
    Fri:5,
    Sat:6,
    Sun:7,
};

export const fullDays:Record<Day,string>={
    Mon:"Monday",
    Tue:"Tuesday",
    Wed:"Wednesday",
    Thu:"Thursday",
    Fri:"Friday",
    Sat:"Saturday",
    Sun:"Sunday",
};

export const raceDistances=[
    "5 km",
    "10 km",
    "Half marathon",
    "Marathon",
] as const;

export type RaceDistance=typeof raceDistances[number];

export const raceDistanceMetres:Record<RaceDistance,number>={
    "5 km":5000,
    "10 km":10000,
    "Half marathon":21097.5,
    "Marathon":42195,
};

export interface AthleteProfile{
    name:string;
    experience:string;
    weeklyDistance:string;
    raceName:string;
    raceDistance:RaceDistance;
    raceDate:string;
    goalTime:string;
    runningDays:Day[];
    longRunDay:Day|"";
    reviewChanges:boolean;
}

export const defaultProfile:AthleteProfile={
    name:"",
    experience:"",
    weeklyDistance:"",
    raceName:"",
    raceDistance:"Half marathon",
    raceDate:"",
    goalTime:"",
    runningDays:["Mon","Tue","Thu","Sun"],
    longRunDay:"Sun",
    reviewChanges:true,
};


// Convert database distance into a race category

export function getRaceDistance(
    metres:number
):RaceDistance|null{
    return raceDistances.find(
        distance=>raceDistanceMetres[distance]===metres
    )??null;
}


// Convert a race time into seconds

export function timeToSeconds(value:string):number|null{
    if(!/^\d+:\d{2}(:\d{2})?$/.test(value)){
        return null;
    }

    const parts=value.split(":").map(Number);

    if(parts[parts.length-1]>=60){
        return null;
    }

    if(parts.length===3&&parts[1]>=60){
        return null;
    }

    const seconds=parts.reduce(
        (total,part)=>total*60+part,0
    );

    if(
        !Number.isSafeInteger(seconds)||
        seconds<=0||
        seconds>2147483647
    ){
        return null;
    }

    return seconds;
}


// Convert seconds into a readable race time

export function formatRaceTime(
    seconds:number|null
):string{
    if(seconds===null){
        return "";
    }

    const hours=Math.floor(seconds/3600);

    const minutes=Math.floor((seconds%3600)/60);

    const remainder=seconds%60;

    const formattedSeconds=String(remainder)
        .padStart(2,"0");

    if(hours===0){
        return `${minutes}:${formattedSeconds}`;
    }

    return `${hours}:${String(minutes).padStart(2,"0")}:${formattedSeconds}`;
}


// Validate a race date

export function validRaceDate(value:string){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)){
        return false;
    }

    const date=new Date(`${value}T00:00:00Z`);

    return (
        Number.isFinite(date.getTime())&&
        date.toISOString().slice(0,10)===value
    );
}