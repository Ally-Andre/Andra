"use client";

import{ useState } from "react";
import type{ FormEvent } from "react";
import Link from "next/link";
import AndraIcon from "@/components/icons/AndraIcon";
import{ createClient } from "@/lib/supabase/client";
import styles from "./auth.module.css";

interface AuthFormProps{
    mode:"login"|"signup";
    initialError?:string;
}

export default function AuthForm({
    mode,
    initialError="",
}:AuthFormProps){
    const isSignup=mode==="signup";

    const [email,setEmail]=useState("");
    const [password,setPassword]=useState("");
    const [confirmPassword,setConfirmPassword]=useState("");
    const [showPassword,setShowPassword]=useState(false);
    const [loading,setLoading]=useState(false);
    const [error,setError]=useState(initialError);
    const [success,setSuccess]=useState(false);

    async function handleSubmit(event:FormEvent<HTMLFormElement>){
        event.preventDefault();

        setError("");

        if(isSignup && password!==confirmPassword){
            setError("Your passwords do not match.");
            return;
        }

        setLoading(true);

        try{
            const supabase=createClient();

            if(isSignup){
                const {data,error}=await supabase.auth.signUp({
                    email:email.trim(),
                    password,
                    options:{
                        emailRedirectTo:`${window.location.origin}/auth/confirm`,
                    },
                });

                if(error){
                    setError(error.message);
                    return;
                }

                if(data.session){
                    window.location.assign("/dashboard");
                    return;
                }

                setPassword("");
                setConfirmPassword("");
                setSuccess(true);
            }else{
                const {error}=await supabase.auth.signInWithPassword({
                    email:email.trim(),
                    password,
                });

                if(error){
                    setError(error.message);
                    return;
                }

                window.location.assign("/dashboard");
            }
        }catch(error){
            console.error("Authentication error",error);

            setError("Something went wrong. Please try again.");
        }finally{
            setLoading(false);
        }
    }

    return (
        <main className={styles.authPage}>

            <section className={styles.brandPanel}>

                <Link href="/" aria-label="Andra home">
                    <span
                        className={styles.logo}
                        role="img"
                        aria-label="Andra"
                    />
                </Link>

                <div className={styles.brandContent}>
                    <h1>Find your stride.</h1>

                    <p>
                        Training that moves with you.
                    </p>

                    <div className={styles.coachMessage}>
                        <AndraIcon name="andre" size={38}/>

                        <span>
                            Your goals. Your pace. Your journey.
                        </span>
                    </div>
                </div>

                <span className={styles.tagline}>
                    Train. Adapt. Evolve.
                </span>

            </section>

            <section className={styles.formSection}>

                {success?(
                    <div
                        className={styles.successMessage}
                        role="status"
                    >
                        <AndraIcon
                            name="andre"
                            size={48}
                        />

                        <h2>Check your inbox.</h2>

                        <p>
                            If registration is available for your
                            email address, you will receive a
                            confirmation email to activate your account.
                        </p>

                        <Link
                            href="/auth/login"
                            className={styles.submitButton}
                        >
                            Back to login
                        </Link>
                    </div>
                ):(
                    <div className={styles.formContent}>

                        <header className={styles.formHeader}>
                            <h2>
                                {isSignup
                                    ?"Find your fresh start."
                                    :"Welcome back."}
                            </h2>

                            <p>
                                {isSignup
                                    ?"Start your training journey with Andra."
                                    :"Ready for your next run?"}
                            </p>
                        </header>

                        <form
                            className={styles.form}
                            onSubmit={handleSubmit}
                        >

                            <div className={styles.field}>
                                <label htmlFor="email">
                                    Email address
                                </label>

                                <input
                                    id="email"
                                    type="email"
                                    placeholder="you@example.com"
                                    autoComplete="email"
                                    value={email}
                                    onChange={event=>setEmail(
                                        event.target.value
                                    )}
                                    required
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="password">
                                    Password
                                </label>

                                <div className={styles.passwordField}>
                                    <input
                                        id="password"
                                        type={showPassword
                                            ?"text"
                                            :"password"}
                                        placeholder="Enter your password"
                                        autoComplete={isSignup
                                            ?"new-password"
                                            :"current-password"}
                                        minLength={isSignup?8:undefined}
                                        value={password}
                                        onChange={event=>setPassword(
                                            event.target.value
                                        )}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className={styles.showPassword}
                                        onClick={()=>setShowPassword(
                                            !showPassword
                                        )}
                                    >
                                        {showPassword?"Hide":"Show"}
                                    </button>
                                </div>

                                {isSignup && (
                                    <small>
                                        At least 8 characters.
                                    </small>
                                )}
                            </div>

                            {isSignup && (
                                <div className={styles.field}>
                                    <label htmlFor="confirmPassword">
                                        Confirm password
                                    </label>

                                    <input
                                        id="confirmPassword"
                                        type={showPassword
                                            ?"text"
                                            :"password"}
                                        autoComplete="new-password"
                                        placeholder="Repeat your password"
                                        value={confirmPassword}
                                        onChange={event=>setConfirmPassword(
                                            event.target.value
                                        )}
                                        required
                                    />
                                </div>
                            )}

                            {error && (
                                <p
                                    className={styles.error}
                                    role="alert"
                                >
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                className={styles.submitButton}
                                disabled={loading}
                            >
                                {loading
                                    ?"Please wait..."
                                    :isSignup
                                        ?"Create account"
                                        :"Log in"}

                                {!loading && <span>→</span>}
                            </button>

                        </form>

                        <p className={styles.switchMode}>
                            {isSignup
                                ?"Already have an account?"
                                :"New to Andra?"}

                            {" "}

                            <Link href={isSignup
                                ?"/auth/login"
                                :"/auth/signup"}
                            >
                                {isSignup
                                    ?"Log in"
                                    :"Create an account"}
                            </Link>
                        </p>

                    </div>
                )}

            </section>

        </main>
    );
}