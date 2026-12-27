create or replace function public.activate_training_plan(
    p_plan_id uuid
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
    v_plan public.training_plans%rowtype;
    v_today date;
    v_workouts integer;
    v_running_workouts integer;

begin

    v_user_id:=auth.uid();

    if v_user_id is null then
        raise exception 'Authentication required.'
            using errcode='42501';
    end if;

    v_today:=timezone(
        'Africa/Johannesburg',
        now()
    )::date;


    -- Serialise plan changes for this athlete

    perform pg_advisory_xact_lock(
        hashtextextended(v_user_id::text,0)
    );


    -- Retrieve and lock the requested plan

    select p.*
    into v_plan
    from public.training_plans p
    where p.id=p_plan_id
        and p.user_id=v_user_id
    for update;

    if not found then
        raise exception 'Training plan unavailable.'
            using errcode='42501';
    end if;


    -- Handle repeated approval

    if v_plan.status='active' then

        return query
        select
            'already_active'::text,
            v_plan.id;

        return;

    end if;


    -- Only drafts can be activated

    if v_plan.status<>'draft' then
        raise exception 'Only draft plans can be activated.'
            using errcode='22023';
    end if;


    -- Reject expired plans

    if v_plan.end_date<v_today then
        raise exception 'This training plan has expired.'
            using errcode='22023';
    end if;


    -- Prevent overlapping active plans

    if exists(
        select 1
        from public.training_plans p
        where p.user_id=v_user_id
            and p.id<>v_plan.id
            and p.status='active'
            and p.start_date<=v_plan.end_date
            and p.end_date>=v_plan.start_date
    ) then
        raise exception 'An overlapping active plan already exists.'
            using errcode='22023';
    end if;


    -- Verify the workout schedule

    select
        count(*),
        count(*) filter(
            where w.workout_type<>'rest'
        )
    into
        v_workouts,
        v_running_workouts
    from public.planned_workouts w
    where w.training_plan_id=v_plan.id
        and w.user_id=v_user_id;

    if v_workouts<>(
        v_plan.end_date-v_plan.start_date+1
    ) then
        raise exception 'Incomplete training schedule.'
            using errcode='22023';
    end if;

    if v_running_workouts=0 then
        raise exception 'No running workouts available.'
            using errcode='22023';
    end if;


    -- Verify one entry per calendar day

    if exists(
        select 1
        from public.planned_workouts w
        where w.training_plan_id=v_plan.id
            and w.user_id=v_user_id
        group by w.scheduled_date
        having count(*)>1
    ) then
        raise exception 'Duplicate workout dates detected.'
            using errcode='22023';
    end if;


    -- Reject workouts outside the plan

    if exists(
        select 1
        from public.planned_workouts w
        where w.training_plan_id=v_plan.id
            and w.user_id=v_user_id
            and (
                w.scheduled_date<v_plan.start_date
                or w.scheduled_date>v_plan.end_date
            )
    ) then
        raise exception 'Workout outside training plan dates.'
            using errcode='22023';
    end if;


    -- Verify running workout steps

    if exists(
        select 1
        from public.planned_workouts w
        where w.training_plan_id=v_plan.id
            and w.user_id=v_user_id
            and w.workout_type<>'rest'
            and not exists(
                select 1
                from public.workout_steps s
                where s.planned_workout_id=w.id
                    and s.user_id=v_user_id
            )
    ) then
        raise exception 'Running workout steps are missing.'
            using errcode='22023';
    end if;


    -- Activate the approved plan

    update public.training_plans p
    set status='active'
    where p.id=v_plan.id
        and p.user_id=v_user_id
        and p.status='draft';

    if not found then
        raise exception 'Unable to activate training plan.';
    end if;


    return query
    select
        'activated'::text,
        v_plan.id;

end;
$$;


-- Restrict execution

revoke all on function
    public.activate_training_plan(uuid)
from public,anon,authenticated;

grant execute on function
    public.activate_training_plan(uuid)
to authenticated;