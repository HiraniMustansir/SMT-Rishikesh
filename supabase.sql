revoke all on schema detour from anon, authenticated;
revoke all on all tables in schema detour from anon, authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('detour','detour',false,5242880,array['image/jpeg','image/png','application/pdf'])
 on conflict(id) do update set public=false;
create table if not exists public.detour_changes(trip uuid primary key references detour.trips on delete cascade, rev bigint);
alter table public.detour_changes enable row level security;
revoke all on public.detour_changes from anon,authenticated;
grant select on public.detour_changes to authenticated;
create or replace function detour.my_trip() returns uuid language sql stable security definer set search_path='' as
 $$select trip from detour.members where account=auth.uid() union select trip from detour.viewers where account=auth.uid()$$;
drop policy if exists own_signal on public.detour_changes;
create policy own_signal on public.detour_changes for select to authenticated using(trip=detour.my_trip());
create or replace function detour.signal() returns trigger language plpgsql as $$
begin
 insert into public.detour_changes values(new.id,new.rev) on conflict(trip) do update set rev=excluded.rev;
 return new;
end $$;
drop trigger if exists signal on detour.trips;
create trigger signal after update on detour.trips for each row execute function detour.signal();
do $$begin
 if not exists(select from pg_publication_tables where pubname='supabase_realtime' and tablename='detour_changes') then
 alter publication supabase_realtime add table public.detour_changes; end if;
end$$;
