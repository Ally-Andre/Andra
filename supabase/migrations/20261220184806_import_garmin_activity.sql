create or replace function public.import_garmin_activity(
    p_activity jsonb,
    p_laps jsonb,
    p_samples jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
    v_user_id uuid:=auth.uid();

    v_activity_id uuid;

    v_activity public.activities%rowtype;

    v_lap_count integer:=0;

    v_sample_count integer:=0;
begin

    -- Verify authentication

    if v_user_id is null then
        raise exception 'Authentication required.'
            using errcode='42501';
    end if;


    -- Validate incoming data

    if jsonb_typeof(p_activity) is distinct from 'object' then
        raise exception 'Invalid activity data.';
    end if;

    if jsonb_typeof(p_laps) is distinct from 'array' then
        raise exception 'Invalid activity laps.';
    end if;

    if jsonb_typeof(p_samples) is distinct from 'array' then
        raise exception 'Invalid activity samples.';
    end if;

    if jsonb_array_length(p_samples)=0 then
        raise exception 'No activity samples provided.';
    end if;


    -- Convert activity data into database types

    select *
    into v_activity
    from jsonb_populate_record(
        null::public.activities,
        p_activity
    );

    if v_activity.source is distinct from 'garmin' then
        raise exception 'Invalid activity source.';
    end if;

    if v_activity.source_activity_id is null
        or btrim(v_activity.source_activity_id)='' then

        raise exception 'Missing Garmin activity ID.';
    end if;

    if v_activity.sport is distinct from 'running' then
        raise exception 'Unsupported activity sport.';
    end if;


    -- Insert the activity

    insert into public.activities(
        user_id,
        source,
        source_activity_id,
        name,
        sport,
        activity_type,
        started_at,
        distance_m,
        elapsed_time_seconds,
        timer_time_seconds,
        moving_time_seconds,
        average_speed_mps,
        max_speed_mps,
        average_heart_rate_bpm,
        max_heart_rate_bpm,
        average_cadence_spm,
        max_cadence_spm,
        elevation_gain_m,
        elevation_loss_m,
        calories,
        average_power_w,
        max_power_w,
        average_temperature_c,
        source_metadata
    )
    values(
        v_user_id,
        'garmin',
        v_activity.source_activity_id,
        v_activity.name,
        v_activity.sport,
        v_activity.activity_type,
        v_activity.started_at,
        v_activity.distance_m,
        v_activity.elapsed_time_seconds,
        v_activity.timer_time_seconds,
        v_activity.moving_time_seconds,
        v_activity.average_speed_mps,
        v_activity.max_speed_mps,
        v_activity.average_heart_rate_bpm,
        v_activity.max_heart_rate_bpm,
        v_activity.average_cadence_spm,
        v_activity.max_cadence_spm,
        v_activity.elevation_gain_m,
        v_activity.elevation_loss_m,
        v_activity.calories,
        v_activity.average_power_w,
        v_activity.max_power_w,
        v_activity.average_temperature_c,
        jsonb_build_object(
            'fit_lap_count',
            jsonb_array_length(p_laps),
            'fit_record_count',
            jsonb_array_length(p_samples)
        )
    )
    on conflict(
        user_id,
        source,
        source_activity_id
    )
    do nothing
    returning id into v_activity_id;


    -- Prevent duplicate imports

    if v_activity_id is null then

        select id
        into v_activity_id
        from public.activities
        where user_id=v_user_id
        and source='garmin'
        and source_activity_id=v_activity.source_activity_id;

        return jsonb_build_object(
            'status','already_imported',
            'activity_id',v_activity_id,
            'laps_imported',0,
            'samples_imported',0
        );

    end if;


    -- Import individual laps

    insert into public.activity_laps(
        activity_id,
        user_id,
        lap_number,
        source_lap_type,
        source_workout_step_index,
        start_offset_seconds,
        distance_m,
        elapsed_time_seconds,
        timer_time_seconds,
        average_speed_mps,
        max_speed_mps,
        average_heart_rate_bpm,
        max_heart_rate_bpm,
        average_cadence_spm,
        elevation_gain_m,
        elevation_loss_m,
        average_power_w
    )
    select
        v_activity_id,
        v_user_id,
        lap.lap_number,
        lap.source_lap_type,
        lap.source_workout_step_index,
        lap.start_offset_seconds,
        lap.distance_m,
        lap.elapsed_time_seconds,
        lap.timer_time_seconds,
        lap.average_speed_mps,
        lap.max_speed_mps,
        lap.average_heart_rate_bpm,
        lap.max_heart_rate_bpm,
        lap.average_cadence_spm,
        lap.elevation_gain_m,
        lap.elevation_loss_m,
        lap.average_power_w
    from jsonb_populate_recordset(
        null::public.activity_laps,
        p_laps
    ) as lap;

    get diagnostics v_lap_count=row_count;


    -- Import individual measurements

    insert into public.activity_samples(
        activity_id,
        user_id,
        sample_index,
        elapsed_milliseconds,
        distance_m,
        speed_mps,
        heart_rate_bpm,
        cadence_spm,
        altitude_m,
        power_w,
        temperature_c,
        latitude,
        longitude
    )
    select
        v_activity_id,
        v_user_id,
        sample.sample_index,
        sample.elapsed_milliseconds,
        sample.distance_m,
        sample.speed_mps,
        sample.heart_rate_bpm,
        sample.cadence_spm,
        sample.altitude_m,
        sample.power_w,
        sample.temperature_c,
        sample.latitude,
        sample.longitude
    from jsonb_populate_recordset(
        null::public.activity_samples,
        p_samples
    ) as sample;

    get diagnostics v_sample_count=row_count;


    -- Return import result

    return jsonb_build_object(
        'status','imported',
        'activity_id',v_activity_id,
        'laps_imported',v_lap_count,
        'samples_imported',v_sample_count
    );

end;
$$;


-- Restrict function access

revoke execute
on function public.import_garmin_activity(jsonb,jsonb,jsonb)
from public,anon;

grant execute
on function public.import_garmin_activity(jsonb,jsonb,jsonb)
to authenticated;