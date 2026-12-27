create or replace function public.save_training_draft(
    p_start_date date,
    p_race_goal_id uuid,
    p_distances integer[]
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

    v_end_date date;

    v_plan_id uuid;

    v_workout_id uuid;

    v_existing_plan_id uuid;

    v_race_date date;

    v_running_days integer;

    v_distance integer;

    v_next_day integer;

    v_day integer;

begin

    -- Require an authenticated athlete

    v_user_id:=auth.uid();

    if v_user_id is null then
        raise exception 'Authentication required.'
            using errcode='42501';
    end if;


    -- Use the South African calendar

    v_today:=timezone(
        'Africa/Johannesburg',
        now()
    )::date;


    -- Validate the start date

    if p_start_date is null
        or p_start_date<v_today
        or p_start_date>v_today+7
        or extract(isodow from p_start_date)<>1
    then
        raise exception 'Invalid draft start date.'
            using errcode='22023';
    end if;

    v_end_date:=p_start_date+6;


    -- Require exactly seven daily distances

    if p_distances is null
        or array_ndims(p_distances) is distinct from 1
        or cardinality(p_distances)<>7
        or array_lower(p_distances,1)<>1
        or array_position(
            p_distances,
            null::integer
        ) is not null
    then
        raise exception 'Expected seven valid daily distances.'
            using errcode='22023';
    end if;


    -- Validate individual distances

    if exists(
        select 1
        from unnest(p_distances) as d(distance)
        where distance<0
            or (
                distance>0
                and distance<500
            )
    ) then
        raise exception 'Invalid workout distance.'
            using errcode='22023';
    end if;


    -- Require between one and three running days

    select count(*)::integer
    into v_running_days
    from unnest(p_distances) as d(distance)
    where distance>0;

    if v_running_days<1
        or v_running_days>3
    then
        raise exception 'Invalid number of running days.'
            using errcode='22023';
    end if;


    -- Prevent consecutive running days,
    -- including the Sunday-to-Monday boundary

    for v_day in 1..7 loop

        v_next_day:=(v_day%7)+1;

        if p_distances[v_day]>0
            and p_distances[v_next_day]>0
        then
            raise exception 'Consecutive running days are not supported.'
                using errcode='22023';
        end if;

    end loop;


    -- Verify ownership of the optional race goal

    if p_race_goal_id is not null then

        select g.race_date
        into v_race_date
        from public.race_goals as g
        where g.id=p_race_goal_id
            and g.user_id=v_user_id;

        if not found then
            raise exception 'Race goal unavailable.'
                using errcode='42501';
        end if;

        if v_race_date is not null
            and v_race_date<=v_end_date
        then
            raise exception 'Race-specific planning is required.'
                using errcode='22023';
        end if;

    end if;


    -- Serialise draft saves for this athlete

    perform pg_advisory_xact_lock(
        hashtextextended(v_user_id::text,0)
    );


    -- Protect existing drafts and active plans

    select p.id
    into v_existing_plan_id
    from public.training_plans as p
    where p.user_id=v_user_id
        and p.status in('draft','active')
        and p.start_date<=v_end_date
        and p.end_date>=p_start_date
    order by p.created_at desc,p.id
    limit 1;

    if found then

        return query
        select
            'existing_plan'::text,
            v_existing_plan_id;

        return;

    end if;


    -- Create the saved draft

    insert into public.training_plans(
        user_id,
        race_goal_id,
        name,
        start_date,
        end_date,
        status
    )
    values(
        v_user_id,
        p_race_goal_id,
        'Base training',
        p_start_date,
        v_end_date,
        'draft'
    )
    returning id into v_plan_id;


    -- Create all seven scheduled calendar entries

    for v_day in 1..7 loop

        v_distance:=p_distances[v_day];


        -- Rest day

        if v_distance=0 then

            insert into public.planned_workouts(
                user_id,
                training_plan_id,
                scheduled_date,
                week_number,
                workout_type,
                title,
                description,
                planned_distance_m,
                planned_duration_seconds,
                status
            )
            values(
                v_user_id,
                v_plan_id,
                p_start_date+v_day-1,
                1,
                'rest',
                'Rest day',
                'No running workout is scheduled.',
                0,
                null,
                'scheduled'
            );


        -- Easy running workout

        else

            insert into public.planned_workouts(
                user_id,
                training_plan_id,
                scheduled_date,
                week_number,
                workout_type,
                title,
                description,
                planned_distance_m,
                planned_duration_seconds,
                status
            )
            values(
                v_user_id,
                v_plan_id,
                p_start_date+v_day-1,
                1,
                'easy',
                'Easy run',
                'Keep the effort comfortable. Distance is a flexible target, not a requirement.',
                v_distance,
                null,
                'scheduled'
            )
            returning id into v_workout_id;


            -- Create the associated workout step

            insert into public.workout_steps(
                user_id,
                planned_workout_id,
                step_order,
                step_type,
                title,
                distance_m,
                duration_seconds,
                fastest_pace_seconds_per_km,
                slowest_pace_seconds_per_km,
                target_hr_min,
                target_hr_max,
                instructions
            )
            values(
                v_user_id,
                v_workout_id,
                1,
                'easy',
                'Comfortable running',
                v_distance,
                null,
                null,
                null,
                null,
                null,
                'Run at a comfortable conversational effort. Shorten or stop the session if needed.'
            );

        end if;

    end loop;


    -- Return the saved plan

    return query
    select
        'saved'::text,
        v_plan_id;

end;
$$;


-- Restrict function execution

revoke all on function
    public.save_training_draft(date,uuid,integer[])
from public,anon,authenticated;

grant execute on function
    public.save_training_draft(date,uuid,integer[])
to authenticated;