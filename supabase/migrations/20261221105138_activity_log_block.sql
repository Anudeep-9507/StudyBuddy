-- StudyBuddy: tie history lines to the plan block they are about, so a block can show its own timeline.
--
-- No foreign key on purpose: a block's history, including the line saying it was deleted, outlives the block.
-- Lines about the day as a whole (goal changes, a timer started without a block) leave it null.

alter table public.activity_log add column plan_item_id uuid;

create index activity_log_plan_item_idx on public.activity_log (plan_item_id, created_at desc)
  where plan_item_id is not null;
