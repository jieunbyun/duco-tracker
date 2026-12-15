-- 0096_todo_flow.sql — Input or Output on a to-do or meeting, as on time entries (0094). Set in the to-do
-- form; logging time from the to-do starts the entry with it.
--
-- todo   flow   'input', 'output' or null.
--
-- Safe to re-run.
alter table todo add column if not exists flow text;
alter table todo drop constraint if exists todo_flow_check;
alter table todo add constraint todo_flow_check check (flow is null or flow in ('input', 'output'));
