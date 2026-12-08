-- 0091_meeting_note.sql — Notes on a meeting series (Meetings, + Note): a few dated words that are not a
-- meeting — an impression of a student's work while reviewing it, say. They show among the series'
-- meetings, by date, and are found by the search.
--
-- meeting_note  the series it is on, the day it is about (noted_on) and its text. Goes with the series.
--
-- Yours alone, as meetings are. Safe to re-run.
create table if not exists meeting_note (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  series_id   uuid not null,
  noted_on    date not null default current_date,
  body        text not null check (btrim(body) <> ''),
  created_at  timestamptz not null default now(),
  foreign key (series_id, user_id) references meeting_series (id, user_id) on delete cascade
);
create index if not exists meeting_note_of on meeting_note (series_id, user_id, noted_on desc);

alter table meeting_note enable row level security;
drop policy if exists owner_all on meeting_note;
create policy owner_all on meeting_note for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on table meeting_note to authenticated;

-- undo, for your own changes only (as 0052)
do $$
begin
  if to_regprocedure('log_change()') is not null then
    drop trigger if exists undo_log on meeting_note;
    create trigger undo_log after insert or update on meeting_note
      for each row when (new.user_id = auth.uid()) execute function log_change();
    drop trigger if exists undo_log_delete on meeting_note;
    create trigger undo_log_delete after delete on meeting_note
      for each row when (old.user_id = auth.uid()) execute function log_change();
  end if;
end $$;
