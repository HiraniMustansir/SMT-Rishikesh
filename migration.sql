create schema if not exists detour;
revoke all on schema detour from public;
create table if not exists detour.trips(
 id uuid primary key, singleton boolean unique default true check(singleton),
 state jsonb not null, rev bigint not null default 0, created timestamptz default now(),
 check(jsonb_array_length(state->'names')=3));
create table if not exists detour.members(
 trip uuid references detour.trips on delete cascade, slot smallint check(slot between 0 and 2),
 account uuid unique, personal jsonb not null, created timestamptz default now(), primary key(trip,slot));
create table if not exists detour.invites(
 trip uuid, slot smallint check(slot in (0,2)), digest text unique not null, expires timestamptz not null,
 primary key(trip,slot),foreign key(trip,slot) references detour.members on delete cascade);
create table if not exists detour.receipts(
 trip uuid, slot smallint, operation uuid, result jsonb not null, created timestamptz default now(),
 primary key(trip,slot,operation), foreign key(trip,slot) references detour.members on delete cascade);
create table if not exists detour.files(
 trip uuid, slot smallint, id uuid, mime text, created timestamptz default now(),
 primary key(trip,id), foreign key(trip,slot) references detour.members on delete cascade);
create table if not exists detour.ledger(
 trip uuid, id uuid, slot smallint, booking_index smallint, amount bigint not null,
 paid bigint[] not null, shares bigint[] not null, rev bigint not null,
 primary key(trip,id),unique(trip,booking_index), foreign key(trip,slot) references detour.members on delete cascade,
 check(array_length(paid,1)=3 and array_length(shares,1)=3 and amount<>0 and
 paid[1]+paid[2]+paid[3]=amount and shares[1]+shares[2]+shares[3]=amount));
create table if not exists detour.snapshots(
 trip uuid, slot smallint, id uuid, content jsonb not null, primary key(trip,id),
 foreign key(trip,slot) references detour.members on delete cascade);
create or replace function detour.validate_state() returns trigger language plpgsql as $$
declare e jsonb; idx int:=0; prior jsonb;
begin
 if new.rev <= old.rev then raise exception 'stale revision'; end if;
 for e in select value from jsonb_array_elements(new.state->'expenses') loop
 insert into detour.ledger values(new.id,(e->>'id')::uuid,(e->>'actor')::int,case when idx<2 then idx end,
 (e->>'n')::bigint,array(select jsonb_array_elements_text(e->'paid')::bigint),
 array(select jsonb_array_elements_text(e->'shares')::bigint),(e->>'rev')::int)
 on conflict(trip,id) do update set amount=excluded.amount,paid=excluded.paid,shares=excluded.shares,rev=excluded.rev;
 idx:=idx+1;
 end loop;
 if idx<2 then raise exception 'missing opening entries'; end if;
 for e in select value from jsonb_array_elements((new.state->'versions')||(new.state->'candidates')) loop
 e:=e-'approvals'-'requests';
 select content into prior from detour.snapshots where trip=new.id and id=(e->>'id')::uuid;
 if prior is null then
 insert into detour.snapshots values(new.id,(e->>'actor')::int,(e->>'id')::uuid,e);
 elsif prior<>e then raise exception 'frozen version'; end if;
 end loop;
 return new;
end $$;
drop trigger if exists validate_state on detour.trips;
create trigger validate_state before update on detour.trips for each row execute function detour.validate_state();
do $$ declare t text;
begin
 foreach t in array array['trips','members','invites','receipts','files','ledger','snapshots'] loop
 execute format('alter table detour.%I enable row level security',t);
 end loop;
end $$;

-- Viewer grants never occupy one of the three financial slots.
create table if not exists detour.viewers(
 id uuid primary key, trip uuid not null references detour.trips on delete cascade,
 label text not null check(length(label) between 1 and 80),
 digest text unique, expires timestamptz not null,
 account uuid unique, created timestamptz default now(), claimed timestamptz,
 check((account is null and digest is not null) or (account is not null and digest is null))
);
alter table detour.viewers enable row level security;
