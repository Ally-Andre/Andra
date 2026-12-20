-- Athlete profiles

create table public.athlete_profiles(
    user_id uuid primary key
        references auth.users(id)
        on delete cascade,

    display_name text not null default '',

    experience text
        check(
            experience in (
                'beginner',
                'intermediate',
                'experienced'
            )
        ),

    weekly_distance_m integer
        check(weekly_distance_m>=0),

    running_days smallint[] not null
        default array[1,2,4,7]::smallint[]
        check(
            running_days <@
                array[1,2,3,4,5,6,7]::smallint[]
            and cardinality(running_days) between 1 and 7
        ),

    long_run_day smallint
        check(long_run_day=any(running_days)),

    review_changes boolean not null default true,

    created_at timestamptz not null default now()
);


-- Race goals

create table public.race_goals(
    id uuid primary key default gen_random_uuid(),

    user_id uuid not null
        references auth.users(id)
        on delete cascade,

    race_name text not null default '',

    distance_m numeric(10,2) not null
        check(distance_m>0),

    race_date date,

    target_time_seconds integer
        check(target_time_seconds>0),

    is_primary boolean not null default false,

    created_at timestamptz not null default now()
);


-- Indexes

create index race_goals_user_id_idx
    on public.race_goals(user_id);

create unique index race_goals_primary_idx
    on public.race_goals(user_id)
    where is_primary=true;


-- Row Level Security

alter table public.athlete_profiles
    enable row level security;

alter table public.race_goals
    enable row level security;


-- API permissions

revoke all on public.athlete_profiles
    from anon,authenticated;

revoke all on public.race_goals
    from anon,authenticated;

grant select,insert,update,delete
    on public.athlete_profiles
    to authenticated;

grant select,insert,update,delete
    on public.race_goals
    to authenticated;


-- Athlete profile policies

create policy "Users can read their own profile"
    on public.athlete_profiles
    for select
    to authenticated
    using((select auth.uid())=user_id);

create policy "Users can create their own profile"
    on public.athlete_profiles
    for insert
    to authenticated
    with check((select auth.uid())=user_id);

create policy "Users can update their own profile"
    on public.athlete_profiles
    for update
    to authenticated
    using((select auth.uid())=user_id)
    with check((select auth.uid())=user_id);

create policy "Users can delete their own profile"
    on public.athlete_profiles
    for delete
    to authenticated
    using((select auth.uid())=user_id);


-- Race goal policies

create policy "Users can read their own race goals"
    on public.race_goals
    for select
    to authenticated
    using((select auth.uid())=user_id);

create policy "Users can create their own race goals"
    on public.race_goals
    for insert
    to authenticated
    with check((select auth.uid())=user_id);

create policy "Users can update their own race goals"
    on public.race_goals
    for update
    to authenticated
    using((select auth.uid())=user_id)
    with check((select auth.uid())=user_id);

create policy "Users can delete their own race goals"
    on public.race_goals
    for delete
    to authenticated
    using((select auth.uid())=user_id);