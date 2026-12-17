-- The week on screen when an idea was cancelled, after which it stops carrying forward.
alter table todo add column if not exists idea_cancelled_week date;

-- Earlier cancellations have no recorded date. Keep them through the migration week.
update todo
set idea_cancelled_week = date_trunc('week', current_date::timestamp)::date
where kind = 'idea' and is_cancelled and idea_cancelled_week is null;
