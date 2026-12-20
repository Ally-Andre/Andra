-- Completed activities

create table public.activities(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id) on delete cascade,

    source text not null
        check(source in(
            'garmin',
            'manual',
            'fit',
            'demo'
        )),

    source_activity_id text,

    name text not null,

    sport text not null default 'running',

    activity_type text,

    started_at timestamptz not null,

    source_timezone text,

    distance_m numeric(12,3)
        check(distance_m>=0),

    elapsed_time_seconds numeric(12,3)
        check(elapsed_time_seconds>=0),

    timer_time_seconds numeric(12,3)
        check(timer_time_seconds>=0),

    moving_time_seconds numeric(12,3)
        check(moving_time_seconds>=0),

    average_speed_mps numeric(8,3),

    max_speed_mps numeric(8,3),

    average_heart_rate_bpm integer,

    max_heart_rate_bpm integer,

    average_cadence_spm numeric(8,2),

    max_cadence_spm numeric(8,2),

    average_power_w numeric(8,2),

    max_power_w numeric(8,2),

    elevation_gain_m numeric(10,2),

    elevation_loss_m numeric(10,2),

    average_stride_length_m numeric(8,3),

    average_ground_contact_time_ms numeric(8,2),

    average_vertical_oscillation_mm numeric(8,2),

    average_vertical_ratio_percent numeric(8,2),

    aerobic_training_effect numeric(4,2),

    anaerobic_training_effect numeric(4,2),

    training_load numeric(10,2),

    calories integer,

    average_temperature_c numeric(6,2),

    perceived_effort integer
        check(perceived_effort between 1 and 10),

    notes text,

    source_metadata jsonb not null default '{}',

    imported_at timestamptz not null default now(),

    updated_at timestamptz not null default now(),

    unique(id,user_id),

    unique(user_id,source,source_activity_id)
);


-- Recorded activity laps and splits

create table public.activity_laps(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id) on delete cascade,

    activity_id uuid not null,

    lap_number integer not null
        check(lap_number>0),

    source_lap_type text,

    source_workout_step_index integer,

    start_offset_seconds numeric(12,3)
        check(start_offset_seconds>=0),

    distance_m numeric(12,3)
        check(distance_m>=0),

    elapsed_time_seconds numeric(12,3)
        check(elapsed_time_seconds>=0),

    timer_time_seconds numeric(12,3)
        check(timer_time_seconds>=0),

    moving_time_seconds numeric(12,3)
        check(moving_time_seconds>=0),

    average_speed_mps numeric(8,3),

    max_speed_mps numeric(8,3),

    average_heart_rate_bpm integer,

    max_heart_rate_bpm integer,

    average_cadence_spm numeric(8,2),

    average_power_w numeric(8,2),

    elevation_gain_m numeric(10,2),

    elevation_loss_m numeric(10,2),

    average_stride_length_m numeric(8,3),

    average_ground_contact_time_ms numeric(8,2),

    average_vertical_oscillation_mm numeric(8,2),

    unique(activity_id,lap_number),

    foreign key(activity_id,user_id)
        references public.activities(id,user_id)
        on delete cascade
);


-- Individual recorded measurements

create table public.activity_samples(
    activity_id uuid not null,

    user_id uuid not null
        references auth.users(id) on delete cascade,

    sample_index integer not null
        check(sample_index>=0),

    elapsed_milliseconds bigint not null
        check(elapsed_milliseconds>=0),

    distance_m numeric(12,3)
        check(distance_m>=0),

    speed_mps numeric(8,3)
        check(speed_mps>=0),

    heart_rate_bpm integer,

    cadence_spm numeric(8,2),

    power_w numeric(8,2),

    altitude_m numeric(10,3),

    temperature_c numeric(6,2),

    stride_length_m numeric(8,3),

    ground_contact_time_ms numeric(8,2),

    vertical_oscillation_mm numeric(8,2),

    vertical_ratio_percent numeric(8,2),

    respiration_rate_bpm numeric(8,2),

    latitude double precision
        check(latitude between -90 and 90),

    longitude double precision
        check(longitude between -180 and 180),

    primary key(activity_id,sample_index),

    foreign key(activity_id,user_id)
        references public.activities(id,user_id)
        on delete cascade,

    check(
        (
            latitude is null
            and longitude is null
        )
        or
        (
            latitude is not null
            and longitude is not null
        )
    )
);


-- Database indexes

create index activities_user_date_idx
    on public.activities(user_id,started_at desc);

create index activity_laps_user_idx
    on public.activity_laps(user_id);

create index activity_samples_user_idx
    on public.activity_samples(user_id);

create index activity_samples_time_idx
    on public.activity_samples(
        activity_id,
        elapsed_milliseconds
    );


-- Enable row-level security

alter table public.activities
    enable row level security;

alter table public.activity_laps
    enable row level security;

alter table public.activity_samples
    enable row level security;


-- Table permissions

revoke all on table
    public.activities,
    public.activity_laps,
    public.activity_samples
from anon,authenticated;

grant select,insert,update,delete on table
    public.activities,
    public.activity_laps,
    public.activity_samples
to authenticated;


-- Activity policies

create policy "Select own activities"
on public.activities
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own activities"
on public.activities
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own activities"
on public.activities
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own activities"
on public.activities
for delete to authenticated
using((select auth.uid())=user_id);


-- Activity lap policies

create policy "Select own activity laps"
on public.activity_laps
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own activity laps"
on public.activity_laps
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own activity laps"
on public.activity_laps
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own activity laps"
on public.activity_laps
for delete to authenticated
using((select auth.uid())=user_id);


-- Activity sample policies

create policy "Select own activity samples"
on public.activity_samples
for select to authenticated
using((select auth.uid())=user_id);

create policy "Insert own activity samples"
on public.activity_samples
for insert to authenticated
with check((select auth.uid())=user_id);

create policy "Update own activity samples"
on public.activity_samples
for update to authenticated
using((select auth.uid())=user_id)
with check((select auth.uid())=user_id);

create policy "Delete own activity samples"
on public.activity_samples
for delete to authenticated
using((select auth.uid())=user_id);