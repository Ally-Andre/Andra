create or replace function public.finalise_training_week(
    p_plan_id uuid,
    p_skipped_workout_ids uuid[],
    p_acknowledged_activity_ids uuid[]
)
returns table(
    status text,
    plan_id uuid
)
language plpgsql
security invoker
set search_path=''
as $$
declare

    v_user_id uuid;

    v_today date;

    v_plan public.training_plans%rowtype;

    v_expected_skipped_ids uuid[];

    v_expected_activity_ids uuid[];

    v_submitted_skipped_ids uuid[];

    v_submitted_activity_ids uuid[];

begin

    -- Require an authenticated athlete

    v_user_id:=auth.uid();

    if v_user_id is null then

        raise exception using
            errcode='42501',
            message='Authentication required.';

    end if;


    -- Use the athlete calendar date

    v_today:=(
        now() at time zone 'Africa/Johannesburg'
    )::date;


    -- Prevent concurrent training operations

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_user_id::text,
            0
        )
    );


    -- Retrieve the athlete-owned training plan

    select tp.*
    into v_plan

    from public.training_plans tp

    where tp.id=p_plan_id
    and tp.user_id=v_user_id

    for update;


    if not found then

        raise exception using
            errcode='42501',
            message='Training plan not found.';

    end if;


    -- Allow safe repeated requests

    if v_plan.status='completed' then

        return query

        select
            'already_completed'::text,
            v_plan.id;

        return;

    end if;


    -- Only active plans may be finalised

    if v_plan.status<>'active' then

        raise exception using
            errcode='55000',
            message='Only active training plans can be finalised.';

    end if;


    -- Require a completed calendar week

    if v_plan.end_date>=v_today then

        raise exception using
            errcode='55000',
            message='The training week has not ended.';

    end if;


    -- Validate the weekly plan structure

    if
        v_plan.end_date-v_plan.start_date<>6
        or extract(isodow from v_plan.start_date)<>1
    then

        raise exception using
            errcode='55000',
            message='The training plan is not a valid seven-day training week.';

    end if;


    -- Require explicit review inputs

    if
        p_skipped_workout_ids is null
        or p_acknowledged_activity_ids is null
    then

        raise exception using
            errcode='22023',
            message='Explicit workout and activity review is required.';

    end if;


    -- Lock the existing workouts

    perform pw.id

    from public.planned_workouts pw

    where pw.training_plan_id=v_plan.id
    and pw.user_id=v_user_id

    for update;


    -- Prevent finalisation of an empty plan

    if not exists(

        select 1

        from public.planned_workouts pw

        where pw.training_plan_id=v_plan.id
        and pw.user_id=v_user_id
        and pw.workout_type<>'rest'

    ) then

        raise exception using
            errcode='55000',
            message='The training plan contains no running workouts.';

    end if;


    -- Verify that workout dates belong to the plan

    if exists(

        select 1

        from public.planned_workouts pw

        where pw.training_plan_id=v_plan.id
        and pw.user_id=v_user_id

        and (
            pw.scheduled_date<v_plan.start_date
            or pw.scheduled_date>v_plan.end_date
        )

    ) then

        raise exception using
            errcode='55000',
            message='The training plan contains invalid workout dates.';

    end if;


    -- Verify completed workouts have confirmed matches

    if exists(

        select 1

        from public.planned_workouts pw

        where pw.training_plan_id=v_plan.id
        and pw.user_id=v_user_id
        and pw.workout_type<>'rest'
        and pw.status='completed'

        and not exists(

            select 1

            from public.workout_activity_matches wam

            where wam.planned_workout_id=pw.id
            and wam.user_id=v_user_id

        )

    ) then

        raise exception using
            errcode='55000',
            message='A completed workout has no confirmed activity match.';

    end if;


    -- Verify existing confirmed matches are consistent

    if exists(

        select 1

        from public.workout_activity_matches wam

        join public.planned_workouts pw
            on pw.id=wam.planned_workout_id
            and pw.user_id=wam.user_id

        left join public.activities a
            on a.id=wam.activity_id
            and a.user_id=wam.user_id

        where pw.training_plan_id=v_plan.id
        and wam.user_id=v_user_id

        and (

            pw.workout_type='rest'

            or pw.status<>'completed'

            or a.id is null

            or a.sport<>'running'

            or a.source='demo'

            or (
                a.started_at at time zone
                'Africa/Johannesburg'
            )::date<>pw.scheduled_date

            or (
                coalesce(a.distance_m,0)<=0
                and coalesce(a.timer_time_seconds,0)<=0
            )

        )

    ) then

        raise exception using
            errcode='55000',
            message='An existing workout match requires correction.';

    end if;


    -- Determine all outstanding running workouts

    select coalesce(
        array_agg(pw.id order by pw.id),
        array[]::uuid[]
    )

    into v_expected_skipped_ids

    from public.planned_workouts pw

    where pw.training_plan_id=v_plan.id
    and pw.user_id=v_user_id
    and pw.workout_type<>'rest'
    and pw.status='scheduled';


    -- Normalise the athlete's submitted skipped workouts

    select array(

        select submitted.id

        from unnest(
            p_skipped_workout_ids
        ) as submitted(id)

        order by submitted.id

    )

    into v_submitted_skipped_ids;


    -- Require an exact match with outstanding workouts

    if v_submitted_skipped_ids
        is distinct from v_expected_skipped_ids
    then

        raise exception using
            errcode='22023',
            message='All outstanding workouts must be explicitly reviewed.';

    end if;


    -- Identify recorded runs not matched to this plan

    select coalesce(
        array_agg(a.id order by a.id),
        array[]::uuid[]
    )

    into v_expected_activity_ids

    from public.activities a

    where a.user_id=v_user_id
    and a.sport='running'
    and a.source<>'demo'

    and a.started_at>=(
        v_plan.start_date::timestamp
        at time zone 'Africa/Johannesburg'
    )

    and a.started_at<(
        (v_plan.end_date+1)::timestamp
        at time zone 'Africa/Johannesburg'
    )

    and not exists(

        select 1

        from public.workout_activity_matches wam

        join public.planned_workouts pw
            on pw.id=wam.planned_workout_id
            and pw.user_id=wam.user_id

        where wam.activity_id=a.id
        and wam.user_id=v_user_id
        and pw.training_plan_id=v_plan.id

    );


    -- Normalise acknowledged recorded runs

    select array(

        select submitted.id

        from unnest(
            p_acknowledged_activity_ids
        ) as submitted(id)

        order by submitted.id

    )

    into v_submitted_activity_ids;


    -- Require acknowledgement of all unmatched runs

    if v_submitted_activity_ids
        is distinct from v_expected_activity_ids
    then

        raise exception using
            errcode='22023',
            message='All unmatched running activities must be acknowledged.';

    end if;


    -- Mark explicitly reviewed workouts as skipped

    update public.planned_workouts pw

    set
        status='skipped',
        updated_at=now()

    where pw.training_plan_id=v_plan.id
    and pw.user_id=v_user_id
    and pw.workout_type<>'rest'
    and pw.status='scheduled'
    and pw.id=any(v_expected_skipped_ids);


    -- Complete the training week

    update public.training_plans tp

    set status='completed'

    where tp.id=v_plan.id
    and tp.user_id=v_user_id;


    -- Return the completed training plan

    return query

    select
        'finalised'::text,
        v_plan.id;

end;
$$;


-- Restrict function execution

revoke all on function
    public.finalise_training_week(uuid,uuid[],uuid[])
from public,anon,authenticated;

grant execute on function
    public.finalise_training_week(uuid,uuid[],uuid[])
to authenticated;