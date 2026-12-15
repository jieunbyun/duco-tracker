-- Keep cancelled small tasks on their day and preserve their completion state for restore.
alter table tidy add column if not exists is_cancelled boolean not null default false;
