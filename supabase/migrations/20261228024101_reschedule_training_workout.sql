-- Retain the history of approved workout movements.
create table public.workout_reschedule_events(
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null
        references auth.users(id)
        on delete cascade,
    training_plan_id uuid not null,
    planned_workout_id uuid not null,
    original_date date not null,
    new_date date not null,
    created_at timestamptz not null default now(),
    foreign key(training_plan_id,user_id)
        references public.training_plans(id,user_id)
        on delete cascade,
    foreign key(planned_workout_id,user_id)
        references public.planned_workouts(id,user_id)
        on delete cascade,
    check(new_date>original_date)
);

create index workout_reschedule_events_plan_idx
on public.workout_reschedule_events(
    user_id,
    training_plan_id,
    created_at desc
);

alter table public.workout_reschedule_events
    enable row level security;

revoke all on table
    public.workout_reschedule_events
from public,anon,authenticated;

grant select,insert on table
    public.workout_reschedule_events
to authenticated;

create policy "Read own reschedule events"
on public.workout_reschedule_events
for select to authenticated
using(
    (select auth.uid())=user_id
);

create policy "Insert own reschedule events"
on public.workout_reschedule_events
for insert to authenticated
with check(
    (select auth.uid())=user_id
);

-- Transactional workout rescheduling.
create or replace function public.reschedule_training_workout(
    p_plan_id uuid,
    p_workout_id uuid,
    p_rest_day_id uuid,
    p_original_date date,
    p_new_date date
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
    v_source public.planned_workouts%rowtype;
    v_target public.planned_workouts%rowtype;
    v_previous date;
    v_next date;
    v_count integer;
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

    -- Serialise training changes.
    perform pg_advisory_xact_lock(
        hashtextextended(v_user_id::text,0)
    );

    -- Retrieve the athlete's active plan.
    select p.*
    into v_plan
    from public.training_plans as p
    where p.id=p_plan_id
        and p.user_id=v_user_id
        and p.status='active'
    for update;

    if not found then
        raise exception 'Active training plan unavailable.'
            using errcode='42501';
    end if;

    -- Require a valid current training week.
    if v_plan.end_date-v_plan.start_date<>6
        or extract(
            isodow from v_plan.start_date
        )<>1
        or v_today<v_plan.start_date
        or v_today>v_plan.end_date
    then
        raise exception 'Only a current active week can be rescheduled.'
            using errcode='22023';
    end if;

    -- Validate the proposed movement.
    if p_original_date is null
        or p_new_date is null
        or p_original_date>=v_today
        or p_new_date<=v_today
        or p_original_date<v_plan.start_date
        or p_new_date>v_plan.end_date
        or p_workout_id=p_rest_day_id
    then
        raise exception 'Invalid rescheduling dates.'
            using errcode='22023';
    end if;

    -- Require a complete seven-day schedule.
    select count(*)
    into v_count
    from public.planned_workouts as w
    where w.training_plan_id=p_plan_id
        and w.user_id=v_user_id;

    if v_count<>7 then
        raise exception 'The training schedule requires review.'
            using errcode='22023';
    end if;

    if exists(
        select 1
        from public.planned_workouts as w
        where w.training_plan_id=p_plan_id
            and w.user_id=v_user_id
            and (
                w.scheduled_date<v_plan.start_date
                or w.scheduled_date>v_plan.end_date
            )
    ) or exists(
        select w.scheduled_date
        from public.planned_workouts as w
        where w.training_plan_id=p_plan_id
            and w.user_id=v_user_id
        group by w.scheduled_date
        having count(*)>1
    ) then
        raise exception 'The training calendar contains invalid dates.'
            using errcode='22023';
    end if;

    -- Lock and validate the missed workout.
    select w.*
    into v_source
    from public.planned_workouts as w
    where w.id=p_workout_id
        and w.training_plan_id=p_plan_id
        and w.user_id=v_user_id
    for update;

    if not found then
        raise exception 'Workout unavailable.'
            using errcode='42501';
    end if;

    if v_source.scheduled_date
            is distinct from p_original_date
        or v_source.status<>'scheduled'
        or v_source.workout_type not in(
            'easy',
            'long',
            'recovery'
        )
        or coalesce(
            v_source.planned_distance_m,
            0
        )<=0
    then
        raise exception 'The original workout is no longer eligible.'
            using errcode='22023';
    end if;

    -- Lock and validate the destination rest day.
    select w.*
    into v_target
    from public.planned_workouts as w
    where w.id=p_rest_day_id
        and w.training_plan_id=p_plan_id
        and w.user_id=v_user_id
    for update;

    if not found then
        raise exception 'Destination workout unavailable.'
            using errcode='42501';
    end if;

    if v_target.scheduled_date
            is distinct from p_new_date
        or v_target.status<>'scheduled'
        or v_target.workout_type<>'rest'
        or coalesce(
            v_target.planned_distance_m,
            0
        )<>0
    then
        raise exception 'The destination is no longer an available rest day.'
            using errcode='22023';
    end if;

    -- Respect the athlete's preferred running days.
    if not exists(
        select 1
        from public.athlete_profiles as a
        where a.user_id=v_user_id
            and extract(
                isodow from p_new_date
            )::integer=any(a.running_days)
    ) then
        raise exception 'The destination is not a preferred running day.'
            using errcode='22023';
    end if;

    -- Protect existing activity associations.
    if exists(
        select 1
        from public.workout_activity_matches as m
        where m.user_id=v_user_id
            and m.planned_workout_id in(
                p_workout_id,
                p_rest_day_id
            )
    ) then
        raise exception 'Matched workouts cannot be moved.'
            using errcode='22023';
    end if;

    -- Protect recorded runs, including unconfirmed
    -- activity evidence and neighbouring dates.
    if exists(
        select 1
        from public.activities as a
        where a.user_id=v_user_id
            and a.sport='running'
            and a.source<>'demo'
            and (
                timezone(
                    'Africa/Johannesburg',
                    a.started_at
                )::date=p_original_date
                or timezone(
                    'Africa/Johannesburg',
                    a.started_at
                )::date between
                    p_new_date-1
                    and p_new_date+1
            )
    ) then
        raise exception 'Recorded running conflicts with the proposed move.'
            using errcode='22023';
    end if;

    -- Protect weekly running-day spacing.
    v_previous:=case
        when p_new_date=v_plan.start_date
            then v_plan.end_date
        else p_new_date-1
    end;

    v_next:=case
        when p_new_date=v_plan.end_date
            then v_plan.start_date
        else p_new_date+1
    end;

    if exists(
        select 1
        from public.planned_workouts as w
        where w.training_plan_id=p_plan_id
            and w.user_id=v_user_id
            and w.id not in(
                p_workout_id,
                p_rest_day_id
            )
            and w.workout_type<>'rest'
            and w.scheduled_date in(
                v_previous,
                v_next
            )
    ) then
        raise exception 'The proposed move creates consecutive running days.'
            using errcode='22023';
    end if;

    -- Check neighbouring active or saved plans.
    if exists(
        select 1
        from public.planned_workouts as w
        join public.training_plans as p
            on p.id=w.training_plan_id
            and p.user_id=w.user_id
        where w.user_id=v_user_id
            and p.status in('active','draft')
            and w.id not in(
                p_workout_id,
                p_rest_day_id
            )
            and w.workout_type<>'rest'
            and w.scheduled_date in(
                p_new_date-1,
                p_new_date+1
            )
    ) then
        raise exception 'The move conflicts with another scheduled running day.'
            using errcode='22023';
    end if;

    -- Protect the following week's boundary.
    if p_new_date=v_plan.end_date
        and exists(
            select 1
            from public.athlete_profiles as a
            where a.user_id=v_user_id
                and 1=any(a.running_days)
        )
    then
        raise exception 'The move conflicts with the preferred Monday schedule.'
            using errcode='22023';
    end if;

    -- Swap dates without changing workout identity,
    -- distance, type or associated workout steps.
    update public.planned_workouts as w
    set
        scheduled_date=case
            when w.id=p_workout_id
                then p_new_date
            else p_original_date
        end,
        updated_at=now()
    where w.training_plan_id=p_plan_id
        and w.user_id=v_user_id
        and w.id in(
            p_workout_id,
            p_rest_day_id
        );

    get diagnostics v_count=row_count;

    if v_count<>2 then
        raise exception 'Unable to update both scheduled dates.';
    end if;

    -- Record the approved movement.
    insert into public.workout_reschedule_events(
        user_id,
        training_plan_id,
        planned_workout_id,
        original_date,
        new_date
    )
    values(
        v_user_id,
        p_plan_id,
        p_workout_id,
        p_original_date,
        p_new_date
    );

    return query
    select
        'rescheduled'::text,
        p_plan_id;
end;
$$;

revoke all on function
    public.reschedule_training_workout(
        uuid,
        uuid,
        uuid,
        date,
        date
    )
from public,anon,authenticated;

grant execute on function
    public.reschedule_training_workout(
        uuid,
        uuid,
        uuid,
        date,
        date
    )
to authenticated;