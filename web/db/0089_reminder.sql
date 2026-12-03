-- 0089_reminder.sql — Reminders: a few words and a date, on their own or attached to anything in the
-- app (a small task, a to-do, a note or topic in Experiments, a project, a milestone, a Pathways item,
-- a meeting, a person in Network, a reading). Listed above the Outlook line in Week; set from the ⏰
-- beside an item, where it is, or from the list itself.
--
-- reminder   title (and detail), the day it is due (remind_on), and how it repeats:
--            every     null: once; else every `step` days, weeks, months or years, or every year on
--                      the (Korean) lunar date of start_on, as repeating small tasks do (0071)
--            start_on  the first date of the series: later dates are counted from it
--            until     a repeating one stops after this day
--            A repeating reminder is one row: ticking it done moves remind_on to its next date (and
--            sets done_on); one that is done for good (once, or past its until) is is_done.
--            about_kind / about_id  what it is attached to, if anything; about_label and about_href
--            are that item's name and where it opens, as they were when the reminder was set, so the
--            list needs no lookups and still reads when the item is deleted (no foreign key: an
--            item may be in any of ten tables).
--
-- Yours alone. Safe to re-run.
create table if not exists reminder (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  title       text not null check (btrim(title) <> ''),
  detail      text,
  remind_on   date not null,
  every       text check (every in ('day', 'week', 'month', 'year', 'lunar_year')),
  step        smallint not null default 1 check (step between 1 and 99),
  start_on    date not null default current_date,
  until       date,
  is_done     boolean not null default false,
  done_on     date,
  about_kind  text check (about_kind in ('tidy', 'todo', 'exp_note', 'exp_topic', 'project', 'milestone',
                                         'pw_node', 'meeting', 'contact', 'reading')),
  about_id    uuid,
  about_label text,
  about_href  text,
  created_at  timestamptz not null default now(),
  check ((about_kind is null) = (about_id is null))
);
create index if not exists reminder_open on reminder (user_id, is_done, remind_on);
create index if not exists reminder_about on reminder (user_id, about_kind, about_id);

alter table reminder enable row level security;
drop policy if exists owner_all on reminder;
create policy owner_all on reminder for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on table reminder to authenticated;

-- undo, for your own changes only (as 0052)
do $$
begin
  if to_regprocedure('log_change()') is not null then
    drop trigger if exists undo_log on reminder;
    create trigger undo_log after insert or update on reminder
      for each row when (new.user_id = auth.uid()) execute function log_change();
    drop trigger if exists undo_log_delete on reminder;
    create trigger undo_log_delete after delete on reminder
      for each row when (old.user_id = auth.uid()) execute function log_change();
  end if;
end $$;
