-- Apply once in the Vanta Supabase project.
begin;
create table public.vanta_library (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 item_key text not null check (length(item_key) between 1 and 320),
 value jsonb not null check (octet_length(value::text) <= 32768),
 primary key (user_id,item_key)
);
alter table public.vanta_library enable row level security;
revoke all on public.vanta_library from public, anon, authenticated;
grant select, insert, update on public.vanta_library to authenticated;
create policy "View own entries" on public.vanta_library for select to authenticated using ((select auth.uid()) = user_id);
create policy "Save own entries" on public.vanta_library for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own entries" on public.vanta_library for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
