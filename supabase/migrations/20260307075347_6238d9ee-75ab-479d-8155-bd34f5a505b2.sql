
create extension if not exists "uuid-ossp";

create table if not exists teams (
  id uuid default uuid_generate_v4() primary key,
  team_name text unique not null,
  college text,
  payment_screenshot_url text,
  payment_verified boolean default false,
  fully_checked_in boolean default false,
  registered_at timestamp with time zone default now()
);

create table if not exists participants (
  id uuid default uuid_generate_v4() primary key,
  team_id uuid references teams(id) on delete cascade,
  team_name text not null,
  team_member_number int not null check (team_member_number between 1 and 4),
  is_team_leader boolean default false,
  name text not null,
  email text,
  phone text,
  college text,
  registration_id text unique not null,
  photo_url text,
  face_descriptor jsonb,
  is_present boolean default false,
  checked_in_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

create table if not exists event_settings (
  id uuid default uuid_generate_v4() primary key,
  event_name text default 'HackMarch 2.0',
  event_date date,
  check_in_open boolean default true,
  face_threshold float default 0.6
);

create index if not exists idx_reg_id on participants(registration_id);
create index if not exists idx_team_name on participants(team_name);
create index if not exists idx_team_id on participants(team_id);
create index if not exists idx_member_num on participants(team_member_number);
create index if not exists idx_is_present on participants(is_present);
create index if not exists idx_is_leader on participants(is_team_leader);

alter table teams enable row level security;
alter table participants enable row level security;
alter table event_settings enable row level security;

create policy "Public read teams" on teams for select using (true);
create policy "Public read parts" on participants for select using (true);
create policy "Public update attendance" on participants for update using (true) with check (true);
create policy "Auth full teams" on teams for insert to authenticated with check (true);
create policy "Auth update teams" on teams for update to authenticated using (true) with check (true);
create policy "Auth delete teams" on teams for delete to authenticated using (true);
create policy "Auth full parts" on participants for insert to authenticated with check (true);
create policy "Auth delete parts" on participants for delete to authenticated using (true);
create policy "Public read settings" on event_settings for select using (true);
create policy "Auth manage settings" on event_settings for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public) values ('participant-photos', 'participant-photos', true) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('payment-screenshots', 'payment-screenshots', true) on conflict do nothing;

create policy "Public read photos" on storage.objects for select using (bucket_id = 'participant-photos');
create policy "Auth upload photos" on storage.objects for insert to authenticated with check (bucket_id = 'participant-photos');
create policy "Public read payments" on storage.objects for select using (bucket_id = 'payment-screenshots');
create policy "Auth upload payments" on storage.objects for insert to authenticated with check (bucket_id = 'payment-screenshots');

create or replace view team_attendance_summary as
select t.id, t.team_name, t.college, t.payment_verified, t.payment_screenshot_url,
  count(p.id) as total_members,
  count(case when p.is_present=true then 1 end) as checked_in_count,
  count(case when p.is_present=false then 1 end) as pending_count,
  case when count(p.id)=count(case when p.is_present=true then 1 end) then true else false end as fully_checked_in,
  min(p.checked_in_at) as first_checkin, max(p.checked_in_at) as last_checkin
from teams t left join participants p on p.team_id=t.id
group by t.id,t.team_name,t.college,t.payment_verified,t.payment_screenshot_url;

insert into event_settings (event_name, event_date, check_in_open) values ('HackMarch 2.0', current_date, true);
