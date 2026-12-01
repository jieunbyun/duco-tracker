-- 0082_exp_note_dormant.sql — Experiments: a note is active, dormant (☾: resting, not in play now,
-- but it may come back) or outdated (⊘: no longer holds). Dormant sits between the two; a note is
-- never both. Run after 0066_experiments.sql. Safe to re-run.
alter table exp_note add column if not exists dormant boolean not null default false;
alter table exp_note drop constraint if exists exp_note_dormant_or_outdated;
alter table exp_note add constraint exp_note_dormant_or_outdated check (not (dormant and outdated));
