"use client";

import{ useState,useEffect,useRef } from "react";
import type{ FormEvent } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import{
    activities,
    getMetrics,
    formatTime,
} from "../activities/data";
import styles from "./andre.module.css";

interface Message{
    role:"andre"|"user";
    content:string;
}

const prompts=[
    "How did my last run go?",
    "Can we adjust my week?",
    "Am I on track for my race?",
    "How did my intervals go?",
];

const initialMessages:Message[]=[
    {
        role:"andre",
        content:"How are you feeling about your training? We can look at your latest run, talk about your goals or figure out your next session together.",
    },
];

function getDemoResponse(message:string){
    const latestActivity=activities[0];
    const metrics=getMetrics(latestActivity);

    switch(message){

        case "How did my last run go?":

            return `In our example data, your latest run was ${metrics.distance.toFixed(1)} km at an average pace of ${formatTime(metrics.pace)}/km, with an average heart rate of ${latestActivity.heartRate} bpm.\n\nOnce Garmin is connected, I'll be able to compare your actual effort against your prescribed workout targets and previous runs.`;

        case "Can we adjust my week?":

            return "Absolutely! Your training programme should fit around your life, not the other way around.\n\nIn the full version, you'll be able to tell me which days you're unavailable, and I'll suggest an updated schedule for you to review before applying it.";

        case "Am I on track for my race?":

            return "Our example half marathon goal is 1:45:00, with a simulated prediction of 1:50:00.\n\nI'll need your actual running history, race date, training consistency and recovery information before I can assess whether you're on track.";

        case "How did my intervals go?":

            return "In the example interval session, you hit three of your six prescribed pace targets. Two intervals were faster and one was slower.\n\nFaster doesn't necessarily mean better. When we have real performance and effort data, we'll be able to evaluate the session in context.";

        default:

            return "Thanks for sharing! This is currently a demo conversation, so I can't provide a personalised response or make real changes to your training yet.\n\nOnce the AI integration is connected, I'll be able to respond using your running history, goals and training programme.";
    }
}

export default function Andre(){
    const [messages,setMessages]=useState<Message[]>(initialMessages);

    const [message,setMessage]=useState("");

    const conversationRef=useRef<HTMLDivElement>(null);

    useEffect(()=>{
        if(conversationRef.current){
            conversationRef.current.scrollTop=
                conversationRef.current.scrollHeight;
        }
    },[messages]);

    function sendMessage(text:string){
        const content=text.trim();

        if(!content){
            return;
        }

        const response=getDemoResponse(content);

        setMessages(previous=>[
            ...previous,
            {
                role:"user",
                content,
            },
            {
                role:"andre",
                content:response,
            },
        ]);

        setMessage("");
    }

    function handleSubmit(event:FormEvent<HTMLFormElement>){
        event.preventDefault();

        sendMessage(message);
    }

    return (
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
                                Here for the good runs, the tough
                                runs and everything in between.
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
                            onClick={()=>{
                                setMessages(initialMessages);
                                setMessage("");
                            }}
                            disabled={messages.length===1}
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

                                {item.role==="andre" && (
                                    <div className={styles.avatar}>

                                        <AndraIcon
                                            name="andre"
                                            size={23}
                                            colour="var(--colour-violet)"
                                        />

                                    </div>
                                )}

                                <div className={styles.messageContent}>

                                    {item.role==="andre" && (
                                        <strong>Andre</strong>
                                    )}

                                    <p>{item.content}</p>

                                </div>

                            </div>
                        ))}

                    </div>

                    {/* Suggested conversations */}

                    <div className={styles.suggestions}>

                        {prompts.map(prompt=>(
                            <button
                                key={prompt}
                                type="button"
                                className={styles.suggestion}
                                onClick={()=>sendMessage(prompt)}
                            >

                                <span>{prompt}</span>

                                <span aria-hidden={true}>↗</span>

                            </button>
                        ))}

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
                            onChange={event=>setMessage(
                                event.target.value
                            )}
                            onKeyDown={event=>{
                                if(
                                    event.key==="Enter"&&
                                    !event.shiftKey&&
                                    !event.nativeEvent.isComposing
                                ){
                                    event.preventDefault();
                                    sendMessage(message);
                                }
                            }}
                        />

                        <button
                            type="submit"
                            className={styles.sendButton}
                            aria-label="Send message"
                            disabled={!message.trim()}
                        >
                            ↑
                        </button>

                    </form>

                    <p className={styles.demoStatus}>
                        Demo conversation · AI not connected
                    </p>

                </section>

                {/* Training context */}

                <aside className={styles.context}>

                    <section className={styles.focus}>

                        <div className={styles.focusHeader}>

                            <span>Current programme</span>

                            <AndraIcon
                                name="race-pace"
                                size={34}
                            />

                        </div>

                        <h2>Half marathon.</h2>

                        <div className={styles.focusMetrics}>

                            <div>

                                <span>Goal time</span>

                                <strong>1:45:00</strong>

                            </div>

                            <div>

                                <span>Training week</span>

                                <strong>4 of 12</strong>

                            </div>

                        </div>

                        <p>Example training programme</p>

                    </section>

                    {/* Data connection */}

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
                            <strong>Example</strong>
                        </div>

                        <div className={styles.connectionRow}>
                            <span>Garmin</span>
                            <strong>Not connected</strong>
                        </div>

                        <div className={styles.connectionRow}>
                            <span>AI coach</span>
                            <strong>Demo mode</strong>
                        </div>

                    </section>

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

                    </section>

                </aside>

            </div>

        </div>
    );
}