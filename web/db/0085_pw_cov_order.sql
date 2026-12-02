-- 0085_pw_cov_order.sql — the activities in Pathways' Ambitions view in your own order, by dragging
-- a row's ⠿ within its type of work (publications, grants, …; the types themselves stay in place).
-- Until you drag them they go by date. Since the Activities view, one order across every type; the
-- Ambitions view shows each type's rows in it. Safe to re-run.
alter table pw_node add column if not exists cov_order integer;
