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

export const raceDistances=[
    "5 km",
    "10 km",
    "Half marathon",
    "Marathon",
] as const;

export type RaceDistance=typeof raceDistances[number];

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

const storageKey="andra-athlete-profile";

const updateEvent="andra-profile-updated";

export function getProfileSnapshot(){
    if(typeof window==="undefined"){
        return null;
    }

    try{
        return localStorage.getItem(storageKey);
    }
    catch{
        return null;
    }
}

export function getServerProfileSnapshot(){
    return null;
}

export function subscribeToProfile(callback:()=>void){
    window.addEventListener("storage",callback);
    window.addEventListener(updateEvent,callback);

    return ()=>{
        window.removeEventListener("storage",callback);
        window.removeEventListener(updateEvent,callback);
    };
}

export function readProfile(snapshot:string|null):AthleteProfile{
    if(!snapshot){
        return {...defaultProfile};
    }

    try{
        const parsed=JSON.parse(snapshot);

        if(!parsed||typeof parsed!=="object"){
            return {...defaultProfile};
        }

        const profile={
            ...defaultProfile,
            ...parsed,
        } as AthleteProfile;

        profile.runningDays=days.filter(
            day=>Array.isArray(parsed.runningDays)&&
                parsed.runningDays.includes(day)
        );

        if(!Array.isArray(parsed.runningDays)){
            profile.runningDays=[...defaultProfile.runningDays];
        }

        if(!profile.runningDays.includes(
            profile.longRunDay as Day
        )){
            profile.longRunDay=profile.runningDays[0]??"";
        }

        if(!raceDistances.includes(profile.raceDistance)){
            profile.raceDistance=defaultProfile.raceDistance;
        }

        return profile;
    }
    catch{
        return {...defaultProfile};
    }
}

export function saveProfile(profile:AthleteProfile){
    localStorage.setItem(
        storageKey,
        JSON.stringify(profile)
    );

    window.dispatchEvent(new Event(updateEvent));
}