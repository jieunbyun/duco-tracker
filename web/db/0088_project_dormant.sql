-- 0088_project_dormant.sql — Planning: a project's status is now only what you tick: dormant (☾: resting,
-- not done, one to revisit), done or dropped; otherwise it is live ('active'), and Planning shows it as
-- planned or active from its dates (planned until its start date, active from then, or with no dates).
-- Planned projects become 'active' (the dates still say planned), and paused ones dormant, the same thing.
-- A dormant project counts no hours in the plan, is offered nowhere for logging, and shows on Planning only
-- with Show ☾ dormant ticked (as done and dropped ones each have their own box). Safe to re-run.
alter table project drop constraint if exists project_status_check;
update project set status = 'active' where status = 'planned';
update project set status = 'dormant' where status = 'paused';
alter table project add constraint project_status_check
  check (status in ('active', 'dormant', 'done', 'dropped'));
alter table project alter column status set default 'active';
