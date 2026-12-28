"use client";

import{
    useState,
    useEffect,
    useRef,
} from "react";

import type{
    FormEvent,
} from "react";

import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{
    formatCoachDistance,
    formatCoachDate,
    formatCoachDuration,
} from "@/lib/ai/andre";

import type{
    AndreMessage,
    AndreContext,
    AndreResponse,
} from "@/lib/ai/andre";

import styles from "./andre.module.css";

import controls from "./andre-controls.module.css";


interface ContextResponse{

    context:AndreContext;

    aiAvailable:boolean;

    error?:string;

}


const prompts=[

    "How did my last run go?",

    "Can we adjust my week?",

    "Am I on track for my race?",

    "How consistent is my training?",

];


const initialMessages:AndreMessage[]=[

    {

        role:"andre",

        content:
            "Hey, runner! Let's talk about your training. We can review your recorded runs, look at your current plan or discuss your progress towards your goals.",

    },

];


export default function Andre(){

    const[messages,setMessages]=useState<
        AndreMessage[]
    >(initialMessages);

    const[message,setMessage]=useState("");

    const[context,setContext]=useState<
        AndreContext|null
    >(null);

    const[loading,setLoading]=useState(true);

    const[pending,setPending]=useState(false);

    const[aiAvailable,setAiAvailable]=useState(false);

    const[useAI,setUseAI]=useState(false);

    const[notice,setNotice]=useState("");

    const[lastMode,setLastMode]=useState<
        "insights"|"ai"|null
    >(null);


    const pendingRef=useRef(false);

    const conversationRef=useRef<
        HTMLDivElement
    >(null);


    // Retrieve the authenticated training context.

    useEffect(()=>{

        const controller=new AbortController();


        async function loadContext(){

            try{

                const response=await fetch(

                    "/api/andre",

                    {

                        method:"GET",

                        cache:"no-store",

                        signal:controller.signal,

                    }

                );


                const data=
                    await response.json() as ContextResponse;


                if(!response.ok){

                    throw new Error(

                        data.error??

                        "Unable to retrieve training context."

                    );

                }


                if(!controller.signal.aborted){

                    setContext(data.context);

                    setAiAvailable(data.aiAvailable);

                }

            }catch(error){

                if(!controller.signal.aborted){

                    setNotice(

                        error instanceof Error

                            ?error.message

                            :"Unable to retrieve training context."

                    );

                }

            }finally{

                if(!controller.signal.aborted){

                    setLoading(false);

                }

            }

        }


        void loadContext();


        return()=>{

            controller.abort();

        };

    },[]);


    // Keep the latest conversation message visible.

    useEffect(()=>{

        if(conversationRef.current){

            conversationRef.current.scrollTop=

                conversationRef.current.scrollHeight;

        }

    },[messages,pending]);


    // Submit a conversation request.

    async function sendMessage(text:string){

        const content=text.trim();


        if(
            !content ||

            content.length>1000 ||

            pendingRef.current
        ){

            return;

        }


        pendingRef.current=true;

        setPending(true);

        setNotice("");


        const nextMessages:AndreMessage[]=[

            ...messages,

            {

                role:"user",

                content,

            },

        ];


        setMessages(nextMessages);

        setMessage("");


        // Limit the supplied conversation history.

        const history=nextMessages

            .slice(-8)

            .map(item=>({

                role:item.role,

                content:

                    item.role==="andre"

                        ?item.content.slice(0,1600)

                        :item.content,

            }));


        try{

            const response=await fetch(

                "/api/andre",

                {

                    method:"POST",

                    headers:{

                        "Content-Type":"application/json",

                    },

                    body:JSON.stringify({

                        messages:history,

                        useAI:
                            useAI&&aiAvailable,

                    }),

                }

            );


            const data=await response.json() as

                AndreResponse&{
                    error?:string;
                };


            if(
                !response.ok ||

                typeof data.content!=="string"
            ){

                throw new Error(

                    data.error??

                    "Andre could not answer your message."

                );

            }


            setMessages(previous=>[

                ...previous,

                {

                    role:"andre",

                    content:data.content,

                },

            ]);


            setContext(data.context);

            setLastMode(data.mode);

            setNotice(data.notice??"");

        }catch(error){

            setNotice(

                error instanceof Error

                    ?error.message

                    :"Unable to send your message. Please try again."

            );

        }finally{

            pendingRef.current=false;

            setPending(false);

        }

    }


    function handleSubmit(
        event:FormEvent<HTMLFormElement>
    ){

        event.preventDefault();

        void sendMessage(message);

    }


    function clearConversation(){

        if(pendingRef.current){

            return;

        }


        setMessages(initialMessages);

        setMessage("");

        setNotice("");

        setLastMode(null);

        setUseAI(false);

    }


    const plan=context?.plan;

    const goal=context?.goal;


    const planStatus=

        plan?.status==="active"

            ?"Active plan"

            :plan?.status==="draft"

                ?"Saved draft"

                :plan?.status==="proposed"

                    ?"Proposed draft"

                    :"No available plan";


    return(

        <div className={styles.andre}>

            <header className={styles.header}>

                <h1>Hey, runner.</h1>

                <p>Your personal running coach</p>

            </header>


            <div className={styles.coachGrid}>

                {/* Conversation */}

                <section className={styles.chat}>

                    <div className={styles.introduction}>

                        <div>

                            <h2>Meet Andre.</h2>

                            <p>

                                Here for the good runs,
                                the tough runs and
                                everything in between.

                            </p>

                        </div>


                        <AndraIcon

                            name="andre"

                            size={76}

                            colour="var(--colour-violet)"

                        />

                    </div>


                    <div className={styles.chatHeader}>

                        <span>Conversation</span>

                        <button

                            type="button"

                            className={styles.clearButton}

                            onClick={clearConversation}

                            disabled={
                                messages.length===1||
                                pending
                            }

                        >

                            New chat

                        </button>

                    </div>


                    <div

                        ref={conversationRef}

                        className={styles.conversation}

                        role="log"

                        aria-label="Conversation with Andre"

                        aria-live="polite"

                        aria-busy={pending}

                    >

                        {messages.map((item,index)=>(

                            <div

                                key={index}

                                className={

                                    item.role==="andre"

                                        ?styles.andreMessage

                                        :styles.userMessage

                                }

                            >

                                {item.role==="andre"&&(

                                    <div className={styles.avatar}>

                                        <AndraIcon

                                            name="andre"

                                            size={23}

                                            colour="var(--colour-violet)"

                                        />

                                    </div>

                                )}


                                <div className={styles.messageContent}>

                                    {item.role==="andre"&&(

                                        <strong>

                                            Andre

                                        </strong>

                                    )}


                                    <p className={controls.messageText}>

                                        {item.content}

                                    </p>

                                </div>

                            </div>

                        ))}


                        {pending&&(

                            <div className={styles.andreMessage}>

                                <div className={styles.avatar}>

                                    <AndraIcon

                                        name="andre"

                                        size={23}

                                        colour="var(--colour-violet)"

                                    />

                                </div>


                                <div className={styles.messageContent}>

                                    <strong>Andre</strong>

                                    <p className={controls.pending}>

                                        Reviewing your training...

                                    </p>

                                </div>

                            </div>

                        )}

                    </div>


                    {/* Suggested conversations */}

                    <div className={styles.suggestions}>

                        {prompts.map(prompt=>(

                            <button

                                key={prompt}

                                type="button"

                                className={styles.suggestion}

                                onClick={()=>{

                                    void sendMessage(prompt);

                                }}

                                disabled={
                                    loading||pending
                                }

                            >

                                <span>

                                    {prompt}

                                </span>

                                <span aria-hidden={true}>

                                    ↗

                                </span>

                            </button>

                        ))}

                    </div>


                    {/* Optional AI coaching consent */}

                    <div className={controls.modePanel}>

                        <label className={controls.modeLabel}>

                            <input

                                type="checkbox"

                                checked={useAI}

                                disabled={
                                    !aiAvailable||
                                    loading||
                                    pending
                                }

                                onChange={event=>

                                    setUseAI(
                                        event.target.checked
                                    )

                                }

                            />

                            <span>

                                Enable AI coaching

                            </span>

                        </label>


                        <p>

                            {aiAvailable

                                ?"When enabled, your messages and selected training summary are sent to OpenAI for conversational coaching."

                                :"AI coaching is not configured. Training insights use your actual Andra data."}

                        </p>

                    </div>


                    {/* Message input */}

                    <form

                        className={styles.composer}

                        onSubmit={handleSubmit}

                    >

                        <textarea

                            value={message}

                            placeholder="Ask Andre anything..."

                            aria-label="Message Andre"

                            rows={2}

                            maxLength={1000}

                            disabled={loading||pending}

                            onChange={event=>

                                setMessage(
                                    event.target.value
                                )

                            }

                            onKeyDown={event=>{

                                if(
                                    event.key==="Enter"&&

                                    !event.shiftKey&&

                                    !event.nativeEvent.isComposing
                                ){

                                    event.preventDefault();

                                    void sendMessage(message);

                                }

                            }}

                        />


                        <button

                            type="submit"

                            className={styles.sendButton}

                            aria-label="Send message"

                            disabled={

                                !message.trim()||

                                pending||

                                loading

                            }

                        >

                            ↑

                        </button>

                    </form>


                    {notice&&(

                        <p

                            className={controls.notice}

                            role="status"

                        >

                            {notice}

                        </p>

                    )}


                    <p className={styles.demoStatus}>

                        {loading

                            ?"Loading training context..."

                            :lastMode==="ai"

                                ?"Last response: AI coaching"

                                :lastMode==="insights"

                                    ?"Last response: training insights"

                                    :(context?"Ready · Real training data":"Training context unavailable")}

                    </p>

                </section>


                {/* Live athlete context */}

                <aside className={styles.context}>

                    <section className={styles.focus}>

                        <div className={styles.focusHeader}>

                            <span>

                                Current programme

                            </span>


                            <AndraIcon

                                name="race-pace"

                                size={34}

                            />

                        </div>


                        <h2>

                            {goal

                                ?`${formatCoachDistance(goal.distanceM)} goal.`

                                :"Your training."}

                        </h2>


                        <div className={styles.focusMetrics}>

                            <div>

                                <span>

                                    Goal time

                                </span>

                                <strong>

                                    {goal?.targetSeconds!=null

                                        ?formatCoachDuration(
                                            goal.targetSeconds
                                        )

                                        :"Not set"}

                                </strong>

                            </div>


                            <div>

                                <span>

                                    Weekly distance

                                </span>

                                <strong>

                                    {plan

                                        ?formatCoachDistance(
                                            plan.totalDistanceM
                                        )

                                        :"—"}

                                </strong>

                            </div>

                        </div>


                        <p>

                            {loading

                                ?"Loading your training programme..."

                                :plan

                                    ?(
                                        `${formatCoachDate(plan.startDate)} – `+

                                        `${formatCoachDate(plan.endDate)}`
                                    )

                                    :"No current training plan available."}

                        </p>

                    </section>


                    {/* Data connection status */}

                    <section className={styles.connection}>

                        <div className={styles.connectionHeader}>

                            <AndraIcon

                                name="progress"

                                size={28}

                            />

                            <h2>Training context</h2>

                        </div>


                        <div className={styles.connectionRow}>

                            <span>Training programme</span>

                            <strong>

                                {loading

                                    ?"Loading..."

                                    :planStatus}

                            </strong>

                        </div>


                        <div className={styles.connectionRow}>

                            <span>Garmin</span>

                            <strong>

                                {loading

                                    ?"Loading..."

                                    :context?.garminAvailable

                                        ?"Runs imported"

                                        :context

                                            ?"No imported runs"

                                            :"Unavailable"}

                            </strong>

                        </div>


                        <div className={styles.connectionRow}>

                            <span>Latest run</span>

                            <strong>

                                {context?.latestRun

                                    ?formatCoachDistance(
                                        context.latestRun.distanceM
                                    )

                                    :"—"}

                            </strong>

                        </div>


                        <div className={styles.connectionRow}>

                            <span>AI coach</span>

                            <strong>

                                {useAI&&aiAvailable

                                    ?"AI enabled"

                                    :"Training insights"}

                            </strong>

                        </div>

                    </section>


                    {/* Completed training review */}

                    {context?.previousReview&&(

                        <section className={styles.connection}>

                            <div className={styles.connectionHeader}>

                                <AndraIcon

                                    name="calendar"

                                    size={28}

                                />

                                <h2>

                                    Previous training week

                                </h2>

                            </div>


                            <div className={styles.connectionRow}>

                                <span>Workouts confirmed</span>

                                <strong>

                                    {context.previousReview.confirmed}

                                    {" / "}

                                    {context.previousReview.planned}

                                </strong>

                            </div>


                            <div className={styles.connectionRow}>

                                <span>Recorded distance</span>

                                <strong>

                                    {formatCoachDistance(

                                        context.previousReview
                                            .recordedDistanceM

                                    )}

                                </strong>

                            </div>

                        </section>

                    )}


                    {/* Related links */}

                    <section className={styles.related}>

                        <Link

                            href="/training"

                            className={styles.relatedLink}

                        >

                            <AndraIcon

                                name="calendar"

                                size={26}

                            />

                            <span>View training plan</span>

                            <strong>→</strong>

                        </Link>


                        <Link

                            href="/activities"

                            className={styles.relatedLink}

                        >

                            <AndraIcon

                                name="running"

                                size={26}

                            />

                            <span>Review recent runs</span>

                            <strong>→</strong>

                        </Link>


                        <Link

                            href="/predictions"

                            className={styles.relatedLink}

                        >

                            <AndraIcon

                                name="race-pace"

                                size={26}

                            />

                            <span>Race predictions</span>

                            <strong>→</strong>

                        </Link>


                        <Link

                            href="/training/history"

                            className={styles.relatedLink}

                        >

                            <AndraIcon

                                name="progress"

                                size={26}

                            />

                            <span>Training history</span>

                            <strong>→</strong>

                        </Link>

                    </section>

                </aside>

            </div>

        </div>

    );
}