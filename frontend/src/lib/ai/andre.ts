export interface AndreMessage{
    role:"andre"|"user";
    content:string;
}


export interface AndreContext{

    asOf:string;

    garminAvailable:boolean;

    latestRun:{

        date:string;

        distanceM:number|null;

        timerSeconds:number|null;

        paceSecondsPerKm:number|null;

        averageHeartRateBpm:number|null;

        intensity:string|null;

    }|null;


    baseline:{

        averageWeeklyDistanceM:number;

        totalRuns:number;

        activeWeeks:number;

        historyQuality:string;

        longestRunM:number;

    };


    goal:{

        distanceM:number;

        raceDate:string|null;

        targetSeconds:number|null;

        equivalentSeconds:number|null;

    }|null;


    plan:{

        status:"active"|"draft"|"proposed";

        startDate:string;

        endDate:string;

        totalDistanceM:number;

        runningDays:number;

        workouts:{

            date:string;

            type:string;

            distanceM:number|null;

            status:string;

        }[];

        reasoning:string[];

    }|null;


    currentReview:{

        planned:number;

        confirmed:number;

        recordedDistanceM:number;

        unconfirmedRuns:number;

    }|null;


    previousReview:{

        startDate:string;

        endDate:string;

        planned:number;

        confirmed:number;

        skipped:number;

        plannedDistanceM:number;

        recordedDistanceM:number;

    }|null;


    draftReviewReason:string|null;

}


export interface AndreRequest{

    messages:AndreMessage[];

    useAI:boolean;

}


export interface AndreResponse{

    content:string;

    mode:"insights"|"ai";

    context:AndreContext;

    notice?:string;

}


export function formatCoachDistance(
    metres:number|null
){

    if(
        metres===null ||

        !Number.isFinite(metres) ||

        metres<0
    ){

        return "Unavailable";

    }

    return `${(metres/1000).toFixed(1)} km`;

}


export function formatCoachDuration(
    seconds:number|null
){

    if(
        seconds===null ||

        !Number.isFinite(seconds) ||

        seconds<=0
    ){

        return "Unavailable";

    }


    const total=Math.round(seconds);

    const hours=Math.floor(total/3600);

    const minutes=Math.floor(
        (total%3600)/60
    );

    const remainder=total%60;


    const formattedSeconds=String(
        remainder
    ).padStart(2,"0");


    if(hours>0){

        return(

            `${hours}:`+

            `${String(minutes).padStart(2,"0")}:`+

            formattedSeconds

        );

    }


    return `${minutes}:${formattedSeconds}`;

}


export function formatCoachDate(
    value:string|null
){

    if(!value){

        return "Not set";

    }


    const date=new Date(
        `${value}T00:00:00Z`
    );


    if(!Number.isFinite(date.getTime())){

        return "Unavailable";

    }


    return new Intl.DateTimeFormat(

        "en-ZA",

        {
            day:"numeric",

            month:"short",

            year:"numeric",

            timeZone:"UTC",
        }

    ).format(date);

}


// Validate incoming conversation data.
// Never trust client-supplied training context.

export function parseAndreRequest(
    value:unknown
):AndreRequest|null{

    if(
        !value ||

        typeof value!=="object" ||

        Array.isArray(value)
    ){

        return null;

    }


    const request=value as Record<
        string,
        unknown
    >;


    if(
        typeof request.useAI!=="boolean" ||

        !Array.isArray(request.messages) ||

        request.messages.length===0 ||

        request.messages.length>10
    ){

        return null;

    }


    const messages:AndreMessage[]=[];

    let totalLength=0;


    for(const item of request.messages){

        if(
            !item ||

            typeof item!=="object" ||

            Array.isArray(item)
        ){

            return null;

        }


        const entry=item as Record<
            string,
            unknown
        >;


        if(
            (
                entry.role!=="user" &&

                entry.role!=="andre"
            ) ||

            typeof entry.content!=="string"
        ){

            return null;

        }


        const content=entry.content.trim();

        const limit=

            entry.role==="user"

                ?1000

                :4000;


        if(
            content.length===0 ||

            content.length>limit
        ){

            return null;

        }


        totalLength+=content.length;


        if(totalLength>14000){

            return null;

        }


        messages.push({

            role:entry.role,

            content,

        });

    }


    if(
        messages[messages.length-1].role!=="user"
    ){

        return null;

    }


    return{

        messages,

        useAI:request.useAI,

    };
}


// Explain available training evidence without
// an external AI service.

export function getLocalAndreResponse(
    message:string,
    context:AndreContext
){

    const query=message.toLowerCase();

    const run=context.latestRun;

    const plan=context.plan;

    const goal=context.goal;


    // Do not infer medical conditions.

    if(
        /chest pain|fainting|passed out|severe dizziness/i
            .test(query)
    ){

        return(
            "Your wellbeing comes first. Stop exercising if you are experiencing concerning symptoms and seek appropriate medical care. Andra cannot diagnose symptoms or determine whether it is safe for you to continue training."
        );

    }


    // Race goals and performance equivalents.

    if(
        /race|marathon|prediction|goal/.test(query)
    ){

        if(!goal){

            return(

                "You haven't set a primary race goal yet.\n\n"+

                "Add a race distance and date in Settings. We can then relate your recorded training to that goal."

            );

        }


        const details=[

            `Your current race goal is ${formatCoachDistance(goal.distanceM)}.`,

            `Race date: ${formatCoachDate(goal.raceDate)}.`,

            `Target time: ${formatCoachDuration(goal.targetSeconds)}.`,

        ];


        if(goal.equivalentSeconds!==null){

            details.push(

                `Your observed-performance equivalent is ${formatCoachDuration(goal.equivalentSeconds)}.`

            );

        }else{

            details.push(
                "A comparable performance equivalent is unavailable in this summary."
            );

        }


        details.push(

            "A performance equivalent is not a guaranteed race result. I cannot establish race readiness from these measurements alone. You can review your detailed evidence on the Predictions page."

        );


        return details.join("\n\n");

    }


    // Interval analysis requires specific evidence.

    if(/interval|repetition|splits/.test(query)){

        return(

            "I don't have a verified interval-by-interval target assessment in this conversation yet.\n\n"+

            "You can review your recorded laps on the Activities page. If a run is matched to a planned workout, its available execution measurements appear in Training. I won't invent interval results."

        );

    }


    // Explain recent recorded running measurements.

    if(
        /last run|latest run|pace|heart rate|recent run/
            .test(query)
    ){

        if(!run){

            return(

                "There are no recorded running activities available yet.\n\n"+

                "Once your activities have been imported, I can explain your recorded distance, duration, pace and available intensity evidence."

            );

        }


        const details=[

            `Your latest recorded run was on ${formatCoachDate(run.date)}.`,

            `Distance: ${formatCoachDistance(run.distanceM)}.`,

            `Timer duration: ${formatCoachDuration(run.timerSeconds)}.`,

        ];


        if(run.paceSecondsPerKm!==null){

            details.push(

                `Timer pace: ${formatCoachDuration(run.paceSecondsPerKm)}/km.`

            );

        }


        if(run.averageHeartRateBpm!==null){

            details.push(

                `Recorded average heart rate: ${Math.round(run.averageHeartRateBpm)} bpm.`

            );

        }


        if(run.intensity){

            details.push(

                `Recorded zone distribution: ${run.intensity}.`

            );

        }


        details.push(

            "These are observed measurements. They do not establish your recovery status or whether the session achieved a planned target."

        );


        return details.join("\n\n");

    }


    // Explain the current or proposed training plan.

    if(
        /adjust|week|training plan|session|schedule/
            .test(query)
    ){

        if(!plan){

            return(

                context.draftReviewReason??

                "There is no available training plan yet. Open Training to review your athlete settings and running history."

            );

        }


        const label=

            plan.status==="active"

                ?"Your active training plan"

                :plan.status==="draft"

                    ?"Your saved draft"

                    :"Your proposed draft";


        const details=[

            `${label} contains ${formatCoachDistance(plan.totalDistanceM)} across ${plan.runningDays} running days.`,

            `Training period: ${formatCoachDate(plan.startDate)} to ${formatCoachDate(plan.endDate)}.`,

        ];


        if(context.currentReview){

            details.push(

                `${context.currentReview.confirmed} of ${context.currentReview.planned} workouts have confirmed activity matches. Recorded running volume is ${formatCoachDistance(context.currentReview.recordedDistanceM)}.`

            );

        }


        if(plan.reasoning.length>0){

            details.push(

                plan.reasoning.slice(0,3).join("\n")

            );

        }


        details.push(

            "I can explain your plan, but I won't silently change approved workouts. Review any proposed changes on the Training page."

        );


        return details.join("\n\n");

    }


    // Explain the recorded training baseline.

    if(
        /progress|consisten|fitness|volume/
            .test(query)
    ){

        return(

            `Your last four completed weeks contain ${context.baseline.totalRuns} recorded runs across ${context.baseline.activeWeeks} active weeks.\n\n`+

            `Average weekly distance: ${formatCoachDistance(context.baseline.averageWeeklyDistanceM)}.\n\n`+

            `Longest recorded run in this period: ${formatCoachDistance(context.baseline.longestRunM)}.\n\n`+

            "These measurements describe your recent running history, rather than proving a particular level of fitness or race readiness."

        );

    }


    return(

        "I can explain your latest run, current training plan, race goal or recent progress using your recorded Andra data.\n\n"+

        "Try one of the suggested questions below. Enable AI coaching if it is configured and you want a more conversational response."

    );

}