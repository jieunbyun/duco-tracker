-- 0084_outlook_gone.sql — ask before a cancelled Outlook event leaves the plan. Until now a kept
-- event that went from Outlook (cancelled or deleted there) was struck through by the sync on its
-- own. Now the sync marks it instead, and Week shows it with a red rim and asks: remove it, keep it
-- struck through, or keep it as planned.
--
-- todo.source_gone   null    in Outlook (or never from it)
--                    'ask'   gone from Outlook, waiting for your answer (red rim in Week)
--                    'kept'  gone from Outlook, answered: the sync asks no more
--                    Back in Outlook, it returns to null.
-- Run after 0033_slot_sync_cancel.sql. Safe to re-run.
alter table todo add column if not exists source_gone text;
alter table todo drop constraint if exists todo_source_gone_check;
alter table todo add constraint todo_source_gone_check check (source_gone in ('ask', 'kept'));
