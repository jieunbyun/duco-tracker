-- 0083_exp_topic_dormant.sql — Experiments: a topic or subtopic is active, dormant (☾: resting, not in
-- play now, but it may come back) or outdated (⊘), as a note is (0082); never both dormant and outdated.
-- An ambition (a subtopic of your ambitions theme) that is dormant shows on Pathways only under All, as an
-- outdated one does. Run after 0070_exp_topic_outdated.sql. Safe to re-run.
alter table exp_topic add column if not exists dormant boolean not null default false;
alter table exp_topic drop constraint if exists exp_topic_dormant_or_outdated;
alter table exp_topic add constraint exp_topic_dormant_or_outdated check (not (dormant and outdated));
