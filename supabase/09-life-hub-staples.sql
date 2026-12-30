-- Life Hub, Money Staples (Improvements batch 1, 30 Dec 2026).
-- Paste into the Supabase SQL Editor (project jcm-apps) and run once. Safe to run again.
-- (08 was the one-off data import file, sent separately and not kept in the repo.)
--
-- A staple is a buy that is bought again and again. Once bought it sits in Money → Staples, apart from the
-- products, ideas and the Bought list; "Need another" puts the same row back on the buy list, and buying it
-- again returns it to Staples. RLS, the "own rows" policy and the grants on brain.buys are unchanged.

alter table brain.buys add column if not exists staple boolean not null default false;

notify pgrst, 'reload schema';

-- Check: one row, staple | boolean | NO
select column_name, data_type, is_nullable from information_schema.columns
where table_schema = 'brain' and table_name = 'buys' and column_name = 'staple';
