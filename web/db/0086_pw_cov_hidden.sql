-- 0086_pw_cov_hidden.sql — hide an activity from Pathways' Ambitions view, so the table shows only
-- the key ones. It stays on the map and in the list; "Show hidden" in the view brings it back.
-- Safe to re-run.
alter table pw_node add column if not exists cov_hidden boolean not null default false;
