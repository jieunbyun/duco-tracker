-- 0088_project_dormant.sql — Planning: a project can be dormant (☾: resting, not done, not in play now,
-- but one to revisit). A dormant project counts no hours in the plan, is offered nowhere for logging, and
-- is listed on Planning apart, under Dormant projects, until you wake it. Safe to re-run.
alter table project drop constraint if exists project_status_check;
alter table project add constraint project_status_check
  check (status in ('planned', 'active', 'paused', 'dormant', 'done', 'dropped'));
