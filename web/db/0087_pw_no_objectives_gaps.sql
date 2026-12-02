-- 0087_pw_no_objectives_gaps.sql — objectives and knowledge gaps leave Pathways entirely: every
-- one is deleted (its arrows, contributors and the rest go with it), and no new one can be made.
-- The app already leaves them out before this is run. Safe to re-run.
delete from pw_node where kind in ('objective', 'gap');

alter table pw_node drop constraint if exists pw_node_kind_check;
alter table pw_node add constraint pw_node_kind_check
  check (kind in ('goal', 'project', 'person', 'grant', 'award'));
