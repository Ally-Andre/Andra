create or replace function public.save_structured_training_draft(
    p_start_date date,
    p_race_goal_id uuid,
    p_distances integer[],
    p_workout_types text[]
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

    v_plan_id uuid;

    v_status text;

    v_workout_id uuid;

    v_day integer;

    v_type text;

    v_long_count integer;

    v_recovery_count integer;

    v_running_count integer;

    v_title text;

    v_description text;

    v_step_title text;

    v_instructions text;

begin

    -- Require authentication.

    v_user_id:=auth.uid();

    if v_user_id is null then

        raise exception 'Authentication required.'
            using errcode='42501';

    end if;


    -- Validate the submitted arrays.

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


    if p_workout_types is null
        or array_ndims(p_workout_types) is distinct from 1
        or cardinality(p_workout_types)<>7
        or array_lower(p_workout_types,1)<>1
        or array_position(
            p_workout_types,
            null::text
        ) is not null
    then

        raise exception 'Expected seven valid workout types.'
            using errcode='22023';

    end if;


    -- Accept only the currently supported
    -- structured workout categories.

    if exists(

        select 1

        from unnest(
            p_workout_types
        ) as w(workout_type)

        where w.workout_type not in(
            'easy',
            'long',
            'recovery',
            'rest'
        )

    ) then

        raise exception 'Unsupported structured workout type.'
            using errcode='22023';

    end if;


    -- Rest days must have zero distance.
    -- Running days must have positive distance.
    -- The original saving function performs
    -- additional distance validation.

    for v_day in 1..7 loop

        if p_workout_types[v_day]='rest'
            and p_distances[v_day]<>0
        then

            raise exception 'Rest days must have zero distance.'
                using errcode='22023';

        end if;


        if p_workout_types[v_day]<>'rest'
            and p_distances[v_day]<=0
        then

            raise exception 'Running workouts require positive distance.'
                using errcode='22023';

        end if;

    end loop;


    -- Validate workout distribution.

    select

        count(*) filter(
            where w.workout_type='long'
        )::integer,

        count(*) filter(
            where w.workout_type='recovery'
        )::integer,

        count(*) filter(
            where w.workout_type<>'rest'
        )::integer

    into

        v_long_count,

        v_recovery_count,

        v_running_count

    from unnest(
        p_workout_types
    ) as w(workout_type);


    if v_long_count>1 then

        raise exception 'Only one long run is supported per week.'
            using errcode='22023';

    end if;


    if v_recovery_count>1 then

        raise exception 'Only one recovery run is supported per week.'
            using errcode='22023';

    end if;


    if v_long_count>0
        and v_running_count<2
    then

        raise exception 'A dedicated long run requires at least two running days.'
            using errcode='22023';

    end if;


    if v_recovery_count>0
        and v_running_count<3
    then

        raise exception 'A dedicated recovery run requires three running days.'
            using errcode='22023';

    end if;


    -- Verify that the long run is the longest
    -- scheduled running workout.
    --
    -- Recovery runs must not exceed the distance
    -- of the other scheduled running workouts.

    for v_day in 1..7 loop

        if p_workout_types[v_day]='long' then

            if exists(

                select 1

                from generate_subscripts(
                    p_distances,
                    1
                ) as d(day_index)

                where d.day_index<>v_day

                    and p_distances[d.day_index]
                        >=p_distances[v_day]

            ) then

                raise exception 'The long run must be longer than the other running workouts.'
                    using errcode='22023';

            end if;

        end if;


        if p_workout_types[v_day]='recovery' then

            if exists(

                select 1

                from generate_subscripts(
                    p_distances,
                    1
                ) as d(day_index)

                where d.day_index<>v_day

                    and p_distances[d.day_index]>0

                    and p_distances[d.day_index]
                        <p_distances[v_day]

            ) then

                raise exception 'The recovery run cannot exceed other running workout distances.'
                    using errcode='22023';

            end if;

        end if;

    end loop;


    -- Reuse the original transactional saving
    -- function and all its existing safeguards.
    --
    -- This includes:
    -- authentication,
    -- race goal ownership,
    -- calendar validation,
    -- distance validation,
    -- running frequency validation,
    -- consecutive running day protection,
    -- advisory locking,
    -- and overlapping plan protection.

    select
        r.status,
        r.plan_id

    into
        v_status,
        v_plan_id

    from public.save_training_draft(
        p_start_date,
        p_race_goal_id,
        p_distances
    ) as r;


    if v_plan_id is null then

        raise exception 'No saved training plan was returned.';

    end if;


    -- Never modify an existing saved or active plan.

    if v_status='existing_plan' then

        return query

        select
            v_status,
            v_plan_id;

        return;

    end if;


    if v_status is distinct from 'saved' then

        raise exception 'Unexpected training draft status.';

    end if;


    -- The original function has created the
    -- seven calendar entries.
    --
    -- Specialise the newly created workouts
    -- inside the same database transaction.

    for v_day in 1..7 loop

        v_type:=p_workout_types[v_day];


        if v_type in('easy','rest') then

            continue;

        end if;


        if v_type='long' then

            v_title:='Long run';

            v_description:=
                'A longer comfortable run within your recorded distance experience.';

            v_step_title:=
                'Comfortable endurance running';

            v_instructions:=
                'Maintain a comfortable conversational effort. Avoid chasing pace and shorten or stop the session if needed.';

        elsif v_type='recovery' then

            v_title:='Recovery run';

            v_description:=
                'A shorter relaxed run with no performance target.';

            v_step_title:=
                'Relaxed recovery running';

            v_instructions:=
                'Keep the session relaxed. Distance is flexible, and the session may be shortened or skipped if needed.';

        end if;


        update public.planned_workouts as w

        set

            workout_type=v_type,

            title=v_title,

            description=v_description,

            updated_at=now()

        where w.training_plan_id=v_plan_id

            and w.user_id=v_user_id

            and w.scheduled_date=
                p_start_date+v_day-1

            and w.workout_type='easy'

        returning w.id into v_workout_id;


        if not found then

            raise exception 'Unable to specialise planned workout.';

        end if;


        -- Long and recovery runs remain
        -- comfortable running sessions.
        --
        -- No unsupported numerical pace
        -- or heart-rate targets are added.

        update public.workout_steps as s

        set

            step_type=case
                when v_type='recovery'
                    then 'recovery'
                else 'easy'
            end,

            title=v_step_title,

            instructions=v_instructions

        where s.planned_workout_id=v_workout_id

            and s.user_id=v_user_id

            and s.step_order=1

            and s.step_type='easy';


        if not found then

            raise exception 'Unable to specialise workout step.';

        end if;

    end loop;


    -- Identify plans containing structured workouts.

    if v_long_count>0
        or v_recovery_count>0
    then

        update public.training_plans as p

        set name='Structured training'

        where p.id=v_plan_id

            and p.user_id=v_user_id

            and p.status='draft';


        if not found then

            raise exception 'Unable to update training plan.';

        end if;

    end if;


    return query

    select
        'saved'::text,
        v_plan_id;

end;
$$;


-- Restrict function execution.

revoke all on function
    public.save_structured_training_draft(
        date,
        uuid,
        integer[],
        text[]
    )
from public,anon,authenticated;


grant execute on function
    public.save_structured_training_draft(
        date,
        uuid,
        integer[],
        text[]
    )
to authenticated;