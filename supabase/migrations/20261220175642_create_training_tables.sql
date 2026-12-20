-- Training programmes

alter table public.race_goals
    add constraint race_goals_id_user_unique
    unique (id,user_id);

create table public.training_plans(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id) on delete cascade,

    race_goal_id uuid,

    name text not null,

    start_date date not null,

    end_date date not null,

    status text not null default 'draft'
        check(status in(
            'draft',
            'active',
            'completed',
            'archived'
        )),

    created_at timestamptz not null default now(),

    unique(id,user_id),

    foreign key(race_goal_id,user_id)
        references public.race_goals(id,user_id),

    check(end_date>=start_date)
);


-- Scheduled workouts

create table public.planned_workouts(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id) on delete cascade,

    training_plan_id uuid not null,

    scheduled_date date not null,

    week_number integer not null
        check(week_number>0),

    workout_type text not null
        check(workout_type in(
            'easy',
            'intervals',
            'tempo',
            'threshold',
            'long',
            'recovery',
            'progression',
            'race',
            'rest'
        )),

    title text not null,

    description text,

    planned_distance_m integer
        check(planned_distance_m>=0),

    planned_duration_seconds integer
        check(planned_duration_seconds>0),

    status text not null default 'scheduled'
        check(status in(
            'scheduled',
            'completed',
            'skipped',
            'cancelled'
        )),

    created_at timestamptz not null default now(),

    updated_at timestamptz not null default now(),

    unique(id,user_id),

    foreign key(training_plan_id,user_id)
        references public.training_plans(id,user_id)
        on delete cascade
);


-- Individual workout steps

create table public.workout_steps(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id) on delete cascade,

    planned_workout_id uuid not null,

    step_order integer not null
        check(step_order>0),

    step_type text not null
        check(step_type in(
            'warmup',
            'easy',
            'interval',
            'tempo',
            'threshold',
            'recovery',
            'race_pace',
            'cooldown'
        )),

    title text not null,

    distance_m integer
        check(distance_m>0),

    duration_seconds integer
        check(duration_seconds>0),

    fastest_pace_seconds_per_km integer
        check(fastest_pace_seconds_per_km>0),

    slowest_pace_seconds_per_km integer
        check(slowest_pace_seconds_per_km>0),

    target_hr_min integer
        check(target_hr_min>0),

    target_hr_max integer
        check(target_hr_max>0),

    instructions text,

    unique(planned_workout_id,step_order),

    foreign key(planned_workout_id,user_id)
        references public.planned_workouts(id,user_id)
        on delete cascade,

    check(
        distance_m is not null
        or duration_seconds is not null
    ),

    check(
        (
            fastest_pace_seconds_per_km is null
            and slowest_pace_seconds_per_km is null
        )
        or
        (
            fastest_pace_seconds_per_km is not null
            and slowest_pace_seconds_per_km is not null
            and fastest_pace_seconds_per_km
                <=slowest_pace_seconds_per_km
        )
    ),

    check(
        (
            target_hr_min is null
            and target_hr_max is null
        )
        or
        (
            target_hr_min is not null
            and target_hr_max is not null
            and target_hr_min<=target_hr_max
        )
    )
);


-- Database indexes

create index training_plans_user_idx
    on public.training_plans(user_id);

create index training_plans_race_goal_idx
    on public.training_plans(race_goal_id,user_id);

create index planned_workouts_user_date_idx
    on public.planned_workouts(user_id,scheduled_date);

create index planned_workouts_plan_idx
    on public.planned_workouts(training_plan_id);

create index workout_steps_user_idx
    on public.workout_steps(user_id);


-- Enable row-level security

alter table public.training_plans
    enable row level security;

alter table public.planned_workouts
    enable row level security;

alter table public.workout_steps
    enable row level security;


-- Restrict table permissions

revoke all on table
    public.training_plans,
    public.planned_workouts,
    public.workout_steps
from anon,authenticated;

grant select,insert,update,delete on table
    public.training_plans,
    public.planned_workouts,
    public.workout_steps
to authenticated;


-- Training plan policies

create policy "Select own training plans"
on public.training_plans
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own training plans"
on public.training_plans
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own training plans"
on public.training_plans
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own training plans"
on public.training_plans
for delete to authenticated
using((select auth.uid())=user_id);


-- Planned workout policies

create policy "Select own planned workouts"
on public.planned_workouts
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own planned workouts"
on public.planned_workouts
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own planned workouts"
on public.planned_workouts
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own planned workouts"
on public.planned_workouts
for delete to authenticated
using((select auth.uid())=user_id);


-- Workout step policies

create policy "Select own workout steps"
on public.workout_steps
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own workout steps"
on public.workout_steps
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own workout steps"
on public.workout_steps
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own workout steps"
on public.workout_steps
for delete to authenticated
using((select auth.uid())=user_id);