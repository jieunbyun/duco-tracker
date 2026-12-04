-- 0090_reminder_meeting_lines.sql — Reminders (0089) on a meeting's agenda items and actions (yours and
-- others'), not only on the meeting as a whole.
--
-- about_kind  'agenda' (an agenda item) or 'action' (a line of My actions or Others' actions). Those lines
--             are text in meeting.sections, with no id of their own: about_id is one made from the
--             meeting, its part and the line's words (lib/meetings.ts, lineId), so the ⏰ finds its
--             reminders again; a line reworded loses its ⏰, but its reminders stay in the list in Week.
--
-- Safe to re-run.
alter table reminder drop constraint if exists reminder_about_kind_check;
alter table reminder add constraint reminder_about_kind_check
  check (about_kind in ('tidy', 'todo', 'exp_note', 'exp_topic', 'project', 'milestone',
                        'pw_node', 'meeting', 'contact', 'reading', 'agenda', 'action'));
