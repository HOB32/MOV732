-- Anonymous read access only to the bounded, aggregate health report.
-- No direct access to health rows, accounts, invitations or authenticated tools.
create or replace function wee_private.dashboard() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(h),'[]'::jsonb) from (
   select platform,source,sum(started) started,sum(failed) failed,sum(stalled) stalled
   from wee_private.health
   where day between current_date-6 and current_date
   group by platform,source order by platform,source
 ) h
$$;
grant usage on schema wee_private to anon;
grant execute on function wee_private.dashboard(),public.wee_dashboard() to anon;
