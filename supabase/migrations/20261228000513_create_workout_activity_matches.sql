-- Persistent associations between planned workouts
-- and recorded running activities.

create table public.workout_activity_matches(

    id uuid primary key
        default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id)
        on delete cascade,

    planned_workout_id uuid not null,

    activity_id uuid not null,

    matched_at timestamptz not null
        default now(),


    -- A workout can have only one confirmed activity.

    unique(planned_workout_id),


    -- An activity cannot complete multiple workouts.

    unique(activity_id),


    -- Both records must belong to the same athlete.

    foreign key(planned_workout_id,user_id)
        references public.planned_workouts(id,user_id)
        on delete cascade,

    foreign key(activity_id,user_id)
        references public.activities(id,user_id)
        on delete no action
        deferrable initially deferred
);


-- Database indexes

create index workout_activity_matches_user_idx
    on public.workout_activity_matches(user_id);


-- Row level security

alter table public.workout_activity_matches
    enable row level security;


-- Athletes may read their own associations.
-- Creation and removal must use the database functions.

revoke all on table
    public.workout_activity_matches
from public,anon,authenticated;

grant select on table
    public.workout_activity_matches
to authenticated;


create policy "Select own workout activity matches"

on public.workout_activity_matches

for select to authenticated

using((select auth.uid())=user_id);



-- Confirm a recorded activity against a planned workout.

create or replace function public.confirm_workout_match(
    p_workout_id uuid,
    p_activity_id uuid
)
returns table(
    status text,
    match_id uuid
)
language plpgsql
security definer
set search_path=''
as $$
declare

    v_user_id uuid:=auth.uid();

    v_workout record;

    v_activity record;

    v_match record;

    v_match_id uuid;

begin

    -- Validate authentication.

    if v_user_id is null then

        raise exception 'Authentication required.'
            using errcode='42501';

    end if;


    -- Validate inputs.

    if p_workout_id is null
        or p_activity_id is null
    then

        raise exception 'Workout and activity IDs are required.'
            using errcode='22023';

    end if;


    -- Serialise training changes for this athlete.

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_user_id::text,
            0
        )
    );


    -- Retrieve the workout and its training plan.

    select

        pw.id,

        pw.status as workout_status,

        pw.workout_type,

        pw.scheduled_date,

        tp.status as plan_status,

        tp.start_date,

        tp.end_date

    into v_workout

    from public.planned_workouts pw

    join public.training_plans tp

        on tp.id=pw.training_plan_id

        and tp.user_id=pw.user_id

    where pw.id=p_workout_id

        and pw.user_id=v_user_id

    for update of pw,tp;


    if not found then

        raise exception 'Workout not found.'
            using errcode='42501';

    end if;


    -- Retrieve the recorded running activity.

    select

        a.id,

        a.sport,

        a.source,

        a.started_at,

        a.distance_m,

        a.timer_time_seconds

    into v_activity

    from public.activities a

    where a.id=p_activity_id

        and a.user_id=v_user_id

    for update;


    if not found then

        raise exception 'Activity not found.'
            using errcode='42501';

    end if;


    -- Check whether this workout already has a match.

    select

        m.id,

        m.activity_id

    into v_match

    from public.workout_activity_matches m

    where m.planned_workout_id=p_workout_id

        and m.user_id=v_user_id;


    if found then

        if v_match.activity_id=p_activity_id

            and v_workout.workout_status='completed'

        then

            return query

            select

                'already_confirmed'::text,

                v_match.id;

            return;

        end if;


        raise exception 'Workout already has a confirmed association.'
            using errcode='22023';

    end if;


    -- Only approved training plans can receive new matches.

    if v_workout.plan_status<>'active' then

        raise exception 'Training plan is not active.'
            using errcode='22023';

    end if;


    -- Only scheduled running workouts can be completed.

    if v_workout.workout_status<>'scheduled' then

        raise exception 'Workout is not scheduled.'
            using errcode='22023';

    end if;


    if v_workout.workout_type='rest' then

        raise exception 'Rest days cannot be matched to runs.'
            using errcode='22023';

    end if;


    -- Validate the workout date.

    if v_workout.scheduled_date<v_workout.start_date

        or v_workout.scheduled_date>v_workout.end_date

    then

        raise exception 'Workout date is outside the training plan.'
            using errcode='22023';

    end if;


    -- Only genuine running activities may be matched.

    if v_activity.sport<>'running'

        or v_activity.source='demo'

    then

        raise exception 'A recorded running activity is required.'
            using errcode='22023';

    end if;


    -- Reject future activities.

    if v_activity.started_at>now() then

        raise exception 'Future activities cannot be matched.'
            using errcode='22023';

    end if;


    -- Require meaningful recorded activity measurements.

    if coalesce(v_activity.distance_m,0)<=0

        and coalesce(v_activity.timer_time_seconds,0)<=0

    then

        raise exception 'Activity measurements are insufficient.'
            using errcode='22023';

    end if;


    -- Match using South African calendar dates.

    if (
        v_activity.started_at
        at time zone 'Africa/Johannesburg'
    )::date<>v_workout.scheduled_date

    then

        raise exception 'Activity date does not match the workout date.'
            using errcode='22023';

    end if;


    -- Prevent the activity from completing another workout.

    if exists(

        select 1

        from public.workout_activity_matches m

        where m.activity_id=p_activity_id

        and m.user_id=v_user_id

    )then

        raise exception 'Activity is already assigned to another workout.'
            using errcode='22023';

    end if;


    -- Create the permanent association.

    insert into public.workout_activity_matches(

        user_id,

        planned_workout_id,

        activity_id

    )

    values(

        v_user_id,

        p_workout_id,

        p_activity_id

    )

    returning id into v_match_id;


    -- Update the workout status atomically.

    update public.planned_workouts pw

    set

        status='completed',

        updated_at=now()

    where pw.id=p_workout_id

        and pw.user_id=v_user_id

        and pw.status='scheduled';


    if not found then

        raise exception 'Workout could not be completed.';

    end if;


    return query

    select

        'confirmed'::text,

        v_match_id;

end;
$$;



-- Undo a previously confirmed workout association.

create or replace function public.undo_workout_match(
    p_workout_id uuid,
    p_activity_id uuid
)
returns table(
    status text,
    match_id uuid
)
language plpgsql
security definer
set search_path=''
as $$
declare

    v_user_id uuid:=auth.uid();

    v_workout record;

    v_match record;

begin

    -- Validate authentication.

    if v_user_id is null then

        raise exception 'Authentication required.'
            using errcode='42501';

    end if;


    -- Validate inputs.

    if p_workout_id is null

        or p_activity_id is null

    then

        raise exception 'Workout and activity IDs are required.'
            using errcode='22023';

    end if;


    -- Use the same athlete-level transaction lock.

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_user_id::text,
            0
        )
    );


    -- Retrieve the athlete's workout.

    select

        pw.status as workout_status,

        tp.status as plan_status

    into v_workout

    from public.planned_workouts pw

    join public.training_plans tp

        on tp.id=pw.training_plan_id

        and tp.user_id=pw.user_id

    where pw.id=p_workout_id

        and pw.user_id=v_user_id

    for update of pw,tp;


    if not found then

        raise exception 'Workout not found.'
            using errcode='42501';

    end if;


    -- Historical plans are not editable through this function.

    if v_workout.plan_status<>'active' then

        raise exception 'Only active training plans can be edited.'
            using errcode='22023';

    end if;


    -- Retrieve the confirmed association.

    select

        m.id,

        m.activity_id

    into v_match

    from public.workout_activity_matches m

    where m.planned_workout_id=p_workout_id

        and m.user_id=v_user_id

    for update;


    if not found then

        if v_workout.workout_status='scheduled' then

            return query

            select

                'already_unmatched'::text,

                null::uuid;

            return;

        end if;


        raise exception 'No confirmed association exists.'
            using errcode='22023';

    end if;


    -- Prevent stale requests from undoing a different match.

    if v_match.activity_id<>p_activity_id then

        raise exception 'The confirmed activity has changed.'
            using errcode='22023';

    end if;


    if v_workout.workout_status<>'completed' then

        raise exception 'Workout status is inconsistent.'
            using errcode='22023';

    end if;


    -- Remove the association without deleting the activity.

    delete from public.workout_activity_matches m

    where m.id=v_match.id

        and m.user_id=v_user_id;


    -- Restore the original scheduled workout.

    update public.planned_workouts pw

    set

        status='scheduled',

        updated_at=now()

    where pw.id=p_workout_id

        and pw.user_id=v_user_id

        and pw.status='completed';


    if not found then

        raise exception 'Workout status could not be restored.';

    end if;


    return query

    select

        'unmatched'::text,

        v_match.id;

end;
$$;



-- Restrict database function execution.

revoke all on function

    public.confirm_workout_match(uuid,uuid),

    public.undo_workout_match(uuid,uuid)

from public,anon,authenticated;


grant execute on function

    public.confirm_workout_match(uuid,uuid),

    public.undo_workout_match(uuid,uuid)

to authenticated;