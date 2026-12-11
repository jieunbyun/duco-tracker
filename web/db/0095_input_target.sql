-- 0095_input_target.sql — the target for the input share on Time (Core hours › Input): of the hours marked
-- Input or Output (0094), the percent you aim to have as input. Set in Planning › Edit targets and settings.
--
-- user_setting  input_target_pct  0–100; 70 unless you change it.
--
-- After 0094. Safe to re-run.
alter table user_setting add column if not exists input_target_pct numeric not null default 70;
alter table user_setting drop constraint if exists user_setting_input_target_pct_check;
alter table user_setting add constraint user_setting_input_target_pct_check check (input_target_pct >= 0 and input_target_pct <= 100);
