create or replace function public.archive_training_draft(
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
    v_user_id uuid:=auth.uid();

    v_status text;

begin

    -- Validate authentication

    if v_user_id is null then
        raise exception 'Authentication required.'
            using errcode='42501';
    end if;


    -- Validate input

    if p_plan_id is null then
        raise exception 'Training plan ID is required.'
            using errcode='22023';
    end if;


    -- Serialise training plan changes for this athlete

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_user_id::text,
            0
        )
    );


    -- Find and lock the athlete's training plan

    select tp.status

    into v_status

    from public.training_plans tp

    where tp.id=p_plan_id
    and tp.user_id=v_user_id

    for update;


    if not found then
        raise exception 'Training plan not found.'
            using errcode='42501';
    end if;


    -- Handle repeated archive requests

    if v_status='archived' then

        return query

        select
            'already_archived'::text,
            p_plan_id;

        return;

    end if;


    -- Only drafts may be discarded

    if v_status<>'draft' then

        raise exception
            'Only draft training plans can be archived.'

            using errcode='22023';

    end if;


    -- Archive without deleting workouts or steps

    update public.training_plans tp

    set status='archived'

    where tp.id=p_plan_id
    and tp.user_id=v_user_id
    and tp.status='draft';


    if not found then

        raise exception 'Training plan could not be archived.';

    end if;


    return query

    select
        'archived'::text,
        p_plan_id;

end;
$$;


-- Restrict function execution

revoke all on function
    public.archive_training_draft(uuid)
from public,anon,authenticated;


grant execute on function
    public.archive_training_draft(uuid)
to authenticated;