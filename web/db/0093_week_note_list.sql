-- 0093_week_note_list.sql — Keep in mind (Week) becomes a list: as many notes as you like, each shown from
-- the week it was written in (week_on) through every later week, until archived. Archived, it shows greyed
-- in the week it was archived in, and no more after it.
--
-- week_note  archived_on  the day it was archived (null: still shown). Shown in the week starting W when
--                         week_on <= W and (archived_on is null or archived_on >= W).
--            No longer one per week.
--
-- After 0092. Safe to re-run.
alter table week_note drop constraint if exists week_note_user_id_week_on_key;
alter table week_note add column if not exists archived_on date;
alter table week_note drop constraint if exists week_note_archived_after;
alter table week_note add constraint week_note_archived_after check (archived_on is null or archived_on >= week_on);
create index if not exists week_note_of on week_note (user_id, week_on);
