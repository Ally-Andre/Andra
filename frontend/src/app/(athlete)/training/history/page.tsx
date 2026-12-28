import Link from "next/link";

import AndraIcon from "@/components/icons/AndraIcon";

import{
    getHistoricalTrainingPlans,
    getHistoricalTrainingPlan,
} from "@/lib/training/historical-plans";

import{
    getWeeklyTrainingReview,
} from "@/lib/training/matching-history";

import type{
    HistoricalPlanList,
} from "@/lib/training/historical-plans";

import type{
    SavedTrainingPlan,
} from "@/lib/training/saved-plans";

import type{
    WeeklyTrainingReview,
} from "@/lib/training/weekly-review";

import WorkoutMatching from "../WorkoutMatching";

import WeeklyReview from "../WeeklyReview";

import FinaliseTrainingWeek from "./FinaliseTrainingWeek";

import styles from "./history.module.css";


export const dynamic="force-dynamic";


interface TrainingHistoryProps{
    searchParams:Promise<{
        plan?:string|string[];
        page?:string|string[];
    }>;
}


interface HistoryData{
    list:HistoricalPlanList;

    selectedPlan:SavedTrainingPlan|null;

    selectedReview:WeeklyTrainingReview|null;
}


function formatDate(date:string){

    return new Intl.DateTimeFormat(
        "en-ZA",
        {
            day:"numeric",
            month:"short",
            year:"numeric",
            timeZone:"UTC",
        }
    ).format(
        new Date(`${date}T00:00:00Z`)
    );
}


function parsePage(value:unknown){

    if(typeof value!=="string"){

        return 1;

    }


    const parsed=Number(value);


    if(
        !Number.isSafeInteger(parsed) ||
        parsed<1 ||
        parsed>10000
    ){

        return 1;

    }

    return parsed;
}


// Retrieve historical training data.

async function loadHistory(
    page:number,
    selectedPlanId:string|null
):Promise<HistoryData|null>{

    try{

        const now=new Date();

        const list=await getHistoricalTrainingPlans(
            page,
            now
        );


        const selectedPlan=

            selectedPlanId

                ?await getHistoricalTrainingPlan(
                    selectedPlanId,
                    now
                )

                :null;


        // Completed plans are read-only.
        // Ended active plans remain eligible
        // for workout review and finalisation.

        const selectedReview=

            selectedPlan?.status==="completed"

                ?await getWeeklyTrainingReview(
                    selectedPlan,
                    now
                )

                :null;


        return{

            list,

            selectedPlan,

            selectedReview,

        };

    }catch(error){

        console.error(
            "Unable to retrieve training history:",
            error
        );

        return null;

    }
}


export default async function TrainingHistory({
    searchParams,
}:TrainingHistoryProps){

    const params=await searchParams;

    const page=parsePage(
        params.page
    );

    const selectedPlanId=

        typeof params.plan==="string"

            ?params.plan

            :null;


    const data=await loadHistory(
        page,
        selectedPlanId
    );


    if(!data){

        return (

            <div className={styles.history}>

                <Link
                    href="/training"
                    className={styles.backLink}
                >

                    ← Back to training

                </Link>

                <header className={styles.header}>

                    <h1>Training history.</h1>

                    <p role="alert">

                        Unable to retrieve your previous
                        training plans.

                    </p>

                </header>

            </div>

        );

    }


    const{
        list,
        selectedPlan,
        selectedReview,
    }=data;


    return (

        <div className={styles.history}>

            {/* Navigation */}

            <Link
                href="/training"
                className={styles.backLink}
            >

                ← Back to training

            </Link>


            <header className={styles.header}>

                <h1>Training history.</h1>

                <p>

                    Revisit your previous training weeks
                    and review your progress.

                </p>

            </header>


            {/* Historical training plans */}

            <section className={styles.planList}>

                <h2>Previous training weeks</h2>


                {list.plans.length===0&&(

                    <div className={styles.empty}>

                        <AndraIcon
                            name="calendar"
                            size={40}
                        />

                        <h3>

                            No previous training weeks yet.

                        </h3>

                        <p>

                            Your approved plans will appear
                            here after their scheduled training
                            periods end.

                        </p>

                        <Link
                            href="/training"
                            className={styles.navigationLink}
                        >

                            View current training plan →

                        </Link>

                    </div>

                )}


                {list.plans.map(plan=>(

                    <Link

                        key={plan.id}

                        href={
                            `/training/history?plan=${plan.id}`+
                            `&page=${list.page}`
                        }

                        scroll={false}

                        aria-current={
                            selectedPlan?.id===plan.id

                                ?"page"

                                :undefined
                        }

                        className={`${styles.planRow} ${
                            selectedPlan?.id===plan.id

                                ?styles.selectedPlan

                                :""
                        }`}

                    >

                        <div className={styles.planIcon}>

                            <AndraIcon
                                name="calendar"
                                size={28}
                            />

                        </div>

                        <div className={styles.planInfo}>

                            <strong>

                                {plan.name}

                            </strong>

                            <span>

                                {formatDate(
                                    plan.start_date
                                )}

                                {" – "}

                                {formatDate(
                                    plan.end_date
                                )}

                            </span>

                        </div>

                        <span className={styles.planStatus}>

                            {plan.status==="completed"

                                ?"Completed"

                                :"Awaiting final review"}

                        </span>

                        <span
                            className={styles.arrow}
                            aria-hidden={true}
                        >

                            →

                        </span>

                    </Link>

                ))}


                {/* Pagination */}

                {(list.page>1||list.hasMore)&&(

                    <nav
                        className={styles.pagination}
                        aria-label="Training history pages"
                    >

                        {list.page>1&&(

                            <Link

                                href={
                                    `/training/history?page=${list.page-1}`
                                }

                                className={styles.navigationLink}

                            >

                                ← Previous

                            </Link>

                        )}

                        <span>

                            Page {list.page}

                        </span>

                        {list.hasMore&&(

                            <Link

                                href={
                                    `/training/history?page=${list.page+1}`
                                }

                                className={styles.navigationLink}

                            >

                                Next →

                            </Link>

                        )}

                    </nav>

                )}

            </section>


            {/* Unavailable selected plan */}

            {selectedPlanId&&!selectedPlan&&(

                <p

                    className={styles.empty}

                    role="status"

                >

                    This historical training plan is
                    unavailable.

                </p>

            )}


            {/* Selected historical review */}

            {selectedPlan&&(

                <section className={styles.selectedReview}>

                    <div className={styles.reviewHeading}>

                        <h2>

                            {selectedPlan.name}

                        </h2>

                        <p>

                            {formatDate(
                                selectedPlan.start_date
                            )}

                            {" – "}

                            {formatDate(
                                selectedPlan.end_date
                            )}

                        </p>

                    </div>


                    {/* Ended plans awaiting finalisation */}

                    {selectedPlan.status==="active"&&(

                        <>

                            <div className={styles.reviewNotice}>

                                <strong>

                                    Awaiting final review

                                </strong>

                                <p>

                                    This training period has ended.
                                    You can still confirm or correct
                                    workout associations before
                                    finalising the week.

                                </p>

                            </div>


                            <WorkoutMatching
                                plan={selectedPlan}
                            />


                            <FinaliseTrainingWeek
                                plan={selectedPlan}
                            />

                        </>

                    )}


                    {/* Completed historical plans */}

                    {selectedPlan.status==="completed"&&
                        selectedReview&&(

                            <>

                                <div className={styles.reviewNotice}>

                                    <strong>

                                        Completed training plan

                                    </strong>

                                    <p>

                                        This plan has been completed.
                                        Workout associations are now
                                        read-only. Recorded activity
                                        statistics may still reflect
                                        newly imported runs.

                                    </p>

                                </div>


                                <WeeklyReview
                                    review={selectedReview}
                                />

                            </>

                        )}

                </section>

            )}

        </div>

    );
}