export interface ProgrammeSeed{
    start_date:string;
    end_date:string;
    workouts:ReadonlyArray<{
        scheduled_date:string;
        workout_type:string;
        planned_distance_m:number|null;
    }>;
}

export interface ProgrammeGoal{
    race_date:string|null;
    distance_m:number;
}

export interface ProgrammeDay{
    date:string;
    type:
        |"easy"
        |"rest"
        |"race"
        |"long"
        |"recovery";
    distanceM:number;
}

export interface ProgrammeWeek{
    startDate:string;
    endDate:string;
    phase:
        |"starting_week"
        |"preparation"
        |"reduced_volume"
        |"race_week";
    trainingDistanceM:number;
    days:ProgrammeDay[];
}

export type ProgrammeResult=
    |{
        status:"available";
        weeks:ProgrammeWeek[];
    }
    |{
        status:"review_required";
        reason:string;
    };

const DAY=86400000;

function parseDay(value:string|null):number|null{
    if(
        !value||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ){
        return null;
    }
    const time=Date.parse(
        value+"T00:00:00Z"
    );
    return Number.isFinite(time)&&
        iso(time/DAY)===value
            ?time/DAY
            :null;
}

function iso(day:number){
    return new Date(day*DAY)
        .toISOString()
        .slice(0,10);
}

function review(reason:string):ProgrammeResult{
    return {
        status:"review_required",
        reason,
    };
}

export function buildRaceProgramme(
    seed:ProgrammeSeed,
    goal:ProgrammeGoal
):ProgrammeResult{
    const start=parseDay(seed.start_date);
    const end=parseDay(seed.end_date);
    const race=parseDay(goal.race_date);

    if(
        start===null||
        end===null||
        end-start!==6||
        new Date(start*DAY).getUTCDay()!==1
    ){
        return review(
            "A complete Monday-to-Sunday starting week is required."
        );
    }

    if(
        race===null||
        !Number.isFinite(goal.distance_m)||
        goal.distance_m<=0
    ){
        return review(
            "Set a valid race date and distance."
        );
    }

    if(race<=end){
        return review(
            "Your race falls before or within the starting week. Review that schedule before planning further."
        );
    }

    if(race-start>=364){
        return review(
            "The programme preview supports up to 52 calendar weeks."
        );
    }

    const template=new Map<
        number,
        {
            type:ProgrammeDay["type"];
            distanceM:number;
        }
    >();

    for(const workout of seed.workouts){
        const date=parseDay(
            workout.scheduled_date
        );
        const distance=
            workout.planned_distance_m;

        if(
            date===null||
            date<start||
            date>end||
            template.has(date-start)
        ){
            return review(
                "The starting week contains invalid or duplicate dates."
            );
        }

        if(
            workout.workout_type==="rest"&&
            (distance===0||distance===null)
        ){
            template.set(
                date-start,
                {
                    type:"rest",
                    distanceM:0,
                }
            );
        }else if(
            (
                workout.workout_type==="easy"||
                workout.workout_type==="long"||
                workout.workout_type==="recovery"
            )&&
            distance!==null&&
            Number.isFinite(distance)&&
            distance>=500
        ){
            template.set(
                date-start,
                {
                    type:workout.workout_type,
                    distanceM:distance,
                }
            );
        }else{
            return review(
                "This programme preview requires a supported running and rest-day schedule."
            );
        }
    }

    if(
        template.size!==7||
        ![...template.values()].some(
            value=>value.distanceM>0
        )
    ){
        return review(
            "The starting week must include seven days and at least one run."
        );
    }

    const raceWeek=
        start+Math.floor((race-start)/7)*7;
    const weeks:ProgrammeWeek[]=[];

    for(
        let monday=start;
        monday<=raceWeek;
        monday+=7
    ){
        const first=monday===start;
        const final=monday===raceWeek;
        const reduced=
            !first&&
            !final&&
            monday===raceWeek-7;

        const phase=
            first
                ?"starting_week"
                :final
                    ?"race_week"
                    :reduced
                        ?"reduced_volume"
                        :"preparation";

        const factor=
            final
                ?0.5
                :reduced
                    ?0.75
                    :1;

        const days:ProgrammeDay[]=[];
        const last=Math.min(
            monday+6,
            race
        );

        for(let day=monday;day<=last;day++){
            if(day===race){
                days.push({
                    date:iso(day),
                    type:"race",
                    distanceM:goal.distance_m,
                });
                continue;
            }

            const original=template.get(
                day-monday
            );

            if(!original){
                return review(
                    "A scheduled training day is missing."
                );
            }

            const scaled=first
                ?original.distanceM
                :Math.floor(
                    original.distanceM*factor/100
                )*100;

            const distance=
                (!first&&day===race-1)||
                scaled<500
                    ?0
                    :scaled;

            // Preserve structured workouts during
            // preparation, but keep projected reduced
            // weeks as comfortable easy running.
            const type=distance>0
                ?reduced||final
                    ?"easy"
                    :original.type
                :"rest";

            days.push({
                date:iso(day),
                type,
                distanceM:distance,
            });
        }

        weeks.push({
            startDate:iso(monday),
            endDate:iso(last),
            phase,
            trainingDistanceM:days.reduce(
                (sum,day)=>sum+(
                    day.type!=="rest"&&
                    day.type!=="race"
                        ?day.distanceM
                        :0
                ),
                0
            ),
            days,
        });
    }

    return {
        status:"available",
        weeks,
    };
}