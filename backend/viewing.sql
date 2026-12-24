create table public.wee_viewing (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title_id text not null check (title_id ~ '^t?[0-9]{1,15}$'),
  device uuid not null,
  metadata jsonb not null check (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=16384 and metadata->>'id'=title_id),
  watched_seconds bigint not null default 0 check(watched_seconds between 0 and 3155760000),
  last_played timestamptz not null default now(),
  primary key (user_id, title_id, device)
);
create index wee_viewing_recent on public.wee_viewing (user_id,last_played desc);
alter table public.wee_viewing enable row level security;
revoke all on public.wee_viewing from public,anon,authenticated;
grant select,insert,update,delete on public.wee_viewing to authenticated;
create policy own_viewing on public.wee_viewing for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
