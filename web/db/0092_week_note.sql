-- 0092_week_note.sql — Keep in mind (Week): a free note for one week, at the top of Week under Reminders —
-- what to have in mind this week. Each week its own; an earlier week's note can be brought forward.
--
-- week_note  the week it is for (week_on: the first day of that week, as Week shows it) and its text.
--            One per week; emptied, it is deleted.
--
-- Yours alone. Safe to re-run.
create table if not exists week_note (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  week_on     date not null,
  body        text not null check (btrim(body) <> ''),
  created_at  timestamptz not null default now(),
  unique (user_id, week_on)
);

alter table week_note enable row level security;
drop policy if exists owner_all on week_note;
create policy owner_all on week_note for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on table week_note to authenticated;

-- undo, for your own changes only (as 0052)
do $$
begin
  if to_regprocedure('log_change()') is not null then
    drop trigger if exists undo_log on week_note;
    create trigger undo_log after insert or update on week_note
      for each row when (new.user_id = auth.uid()) execute function log_change();
    drop trigger if exists undo_log_delete on week_note;
    create trigger undo_log_delete after delete on week_note
      for each row when (old.user_id = auth.uid()) execute function log_change();
  end if;
end $$;
