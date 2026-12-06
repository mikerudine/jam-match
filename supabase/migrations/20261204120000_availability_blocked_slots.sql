-- Weekly hour-level hard-no slots (red in the hours grid).
-- Matching still uses availability_slots only; blocked is UX + explicit "can't".

create table jam.availability_blocked_slots (
  user_id uuid not null references jam.profiles (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  hour smallint not null check (hour between 0 and 23),
  primary key (user_id, day_of_week, hour)
);

create index availability_blocked_user_idx
  on jam.availability_blocked_slots (user_id);

alter table jam.availability_blocked_slots enable row level security;

create policy availability_blocked_slots_select_own
  on jam.availability_blocked_slots for select
  to authenticated
  using (user_id = auth.uid());

create policy availability_blocked_slots_insert_own
  on jam.availability_blocked_slots for insert
  to authenticated
  with check (user_id = auth.uid());

create policy availability_blocked_slots_delete_own
  on jam.availability_blocked_slots for delete
  to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on jam.availability_blocked_slots to authenticated;

create table jam.jam_availability_blocked_slots (
  jam_id uuid not null,
  user_id uuid not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  hour smallint not null check (hour between 0 and 23),
  primary key (jam_id, user_id, day_of_week, hour),
  foreign key (jam_id, user_id)
    references jam.jam_availability (jam_id, user_id) on delete cascade
);

create index jam_availability_blocked_slots_user_idx
  on jam.jam_availability_blocked_slots (user_id, jam_id);

alter table jam.jam_availability_blocked_slots enable row level security;

create policy jam_availability_blocked_slots_select_participants
  on jam.jam_availability_blocked_slots for select
  to authenticated
  using (jam.is_jam_participant(jam_id, auth.uid()));

create policy jam_availability_blocked_slots_insert_own
  on jam.jam_availability_blocked_slots for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and jam.is_jam_participant(jam_id, auth.uid())
  );

create policy jam_availability_blocked_slots_delete_own
  on jam.jam_availability_blocked_slots for delete
  to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on jam.jam_availability_blocked_slots to authenticated;
