-- Execute in the app project. Only aggregate counters are stored for opt-in playback reports.
create schema if not exists wee_private;
revoke all on schema wee_private from public, anon, authenticated;
grant usage on schema wee_private to authenticated;

create table wee_private.health (
 day date not null, platform text not null, source smallint not null,
 started integer not null default 0, failed integer not null default 0, stalled integer not null default 0,
 primary key(day,platform,source)
);
alter table wee_private.health enable row level security;
create table wee_private.admins (account uuid primary key references auth.users on delete cascade);
alter table wee_private.admins enable row level security;
create table wee_private.lists (
 invitation uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 36), titles jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now(),
 check(jsonb_typeof(titles)='array' and jsonb_array_length(titles)<=100 and octet_length(titles::text)<=80000)
);
create index wee_lists_owner on wee_private.lists(owner_id);
alter table wee_private.lists enable row level security;
revoke all on all tables in schema wee_private from public,anon,authenticated;

create function wee_private.sessions() returns table(device text,last_seen timestamptz,current_device boolean)
language sql stable security definer set search_path='' as $$
 select case when user_agent ~* '(TV|Tizen|Web0S|AFT[A-Z])' then 'TV'
             when user_agent ~* 'iPhone|iPad' then 'iPhone or iPad'
             when user_agent ~* 'Android' then 'Android'
             when user_agent ~* 'Windows' then 'Windows'
             when user_agent ~* 'Macintosh' then 'Mac'
             else 'Browser' end,
        coalesce(refreshed_at::timestamptz,updated_at,created_at),
        id::text=(auth.jwt()->>'session_id')
 from auth.sessions where user_id=auth.uid() and (not_after is null or not_after>now())
 order by 3 desc,2 desc limit 50
$$;
create function public.wee_sessions() returns table(device text,last_seen timestamptz,current_device boolean)
language sql stable security invoker set search_path='' as $$ select * from wee_private.sessions() $$;

create function wee_private.report(p text,s integer,e text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p not in ('tv','phone','desktop') or s not between 0 and 32 or e not in ('started','failed','stalled') then return; end if;
 insert into wee_private.health(day,platform,source,started,failed,stalled)
 values(current_date,p,s,(e='started')::integer,(e='failed')::integer,(e='stalled')::integer)
 on conflict(day,platform,source) do update set
 started=wee_private.health.started+excluded.started, failed=wee_private.health.failed+excluded.failed, stalled=wee_private.health.stalled+excluded.stalled;
end $$;
create function public.wee_report(p text,s integer,e text) returns void
language sql security invoker set search_path='' as $$ select wee_private.report(p,s,e) $$;
create function wee_private.dashboard() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id') or
    not (coalesce(auth.jwt()->'app_metadata'->>'wee_admin','')='true' or exists(select 1 from wee_private.admins where account=auth.uid()))
 then return null; end if;
 return coalesce((select jsonb_agg(h) from (select platform,source,sum(started) started,sum(failed) failed,sum(stalled) stalled
    from wee_private.health where day>=current_date-6 group by platform,source order by platform,source) h),'[]'::jsonb);
end $$;
create function public.wee_dashboard() returns jsonb language sql stable security invoker set search_path='' as $$ select wee_private.dashboard() $$;

-- The unguessable invitation grants access to this list only. No participant identities are returned.
create function wee_private.shared(action text,code uuid,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l wee_private.lists; items jsonb;
begin
 if auth.uid() is null or not exists(select 1 from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id') then return null; end if;
 if action='create' then
   if (select count(*) from wee_private.lists where owner_id=auth.uid())>=40 then raise exception 'List limit reached'; end if;
   insert into wee_private.lists(owner_id,name,titles) values(auth.uid(),left(payload->>'name',36),payload->'titles') returning * into l;
 else
   select * into l from wee_private.lists where invitation=code for update;
   if not found then return null; end if;
   if action='revoke' and l.owner_id=auth.uid() then
     delete from wee_private.lists where invitation=code;
     return '{"revoked":true}'::jsonb;
   elsif action in ('add','remove') then
     if action='remove' and l.owner_id<>auth.uid() then return null; end if;
     if jsonb_typeof(payload)<>'object' or coalesce(payload->>'id','') !~ '^t?[0-9]{1,12}$' or octet_length(payload::text)>1500 then return null; end if;
     select coalesce(jsonb_agg(t),'[]'::jsonb) into items from jsonb_array_elements(l.titles) t where t->>'id'<>payload->>'id';
     if action='add' then items=jsonb_build_array(payload)||items; end if;
     update wee_private.lists set titles=items,updated_at=now() where invitation=code returning * into l;
   elsif action<>'read' then return null;
   end if;
 end if;
 return jsonb_build_object('id',l.invitation,'name',l.name,'titles',l.titles,'owner',l.owner_id=auth.uid());
end $$;
create function public.wee_shared(action text,code uuid,payload jsonb) returns jsonb language sql security invoker set search_path='' as $$ select wee_private.shared(action,code,payload) $$;

revoke execute on all functions in schema wee_private from public,anon;
grant execute on all functions in schema wee_private to authenticated;
revoke execute on function public.wee_sessions(),public.wee_report(text,integer,text),public.wee_dashboard(),public.wee_shared(text,uuid,jsonb) from public,anon;
grant execute on function public.wee_sessions(),public.wee_report(text,integer,text),public.wee_dashboard(),public.wee_shared(text,uuid,jsonb) to authenticated;
