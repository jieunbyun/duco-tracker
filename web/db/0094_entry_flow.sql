-- 0094_entry_flow.sql — Input or Output on each time entry: whether a session was taking in (reading,
-- learning, listening, meetings where you mostly receive) or putting out (writing, building, teaching,
-- deciding). Unset is fine: it counts as neither. Time shows the split, under Core hours.
--
-- time_entry   flow   'input', 'output' or null.
-- entry_hours  gains flow, at the end (create or replace may only add columns there).
--
-- Safe to re-run.
alter table time_entry add column if not exists flow text;
alter table time_entry drop constraint if exists time_entry_flow_check;
alter table time_entry add constraint time_entry_flow_check check (flow is null or flow in ('input', 'output'));

create or replace view entry_hours with (security_invoker = true) as
select e.id,
       e.started_at,
       (e.started_at at time zone 'UTC')::date as entry_date,
       e.minutes / 60.0 as hours,
       e.is_core,
       e.description,
       a.id  as area_id,      a.label as area_label,
       c.id  as category_id,  c.label as category_label, c.kind as category_kind,
       p.id  as project_id,   p.name  as project_name,
       m.id  as milestone_id, m.title as milestone_title,
       e.flow
from time_entry e
join category c on c.id = e.category_id
join area a     on a.id = c.area_id
left join project p   on p.id = e.project_id
left join milestone m on m.id = e.milestone_id;

grant select on entry_hours to authenticated;
