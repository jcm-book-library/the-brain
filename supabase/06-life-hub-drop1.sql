-- Life Hub, drop 1 (shell, front page, Notes, phone quick-add, Calendar).
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again: it only adds the columns if they are missing.
--
-- Only adds columns to tables that already exist. The Brain keeps working as it is:
-- it reads and writes only the columns it knows, so it never touches these, and
-- Check / Copy Supabase -> Sheet ignore them too. RLS and access rules on both
-- tables are unchanged (still "own rows", nothing for anon).

-- Notes become an inbox that gets cleared.
--   status    empty = in the Inbox; kept = in the Kept drawer; sent = moved to another
--             section; gone = let go (kept for Undo and history, hidden everywhere)
--   kept_as   the Kept topic: Ideas, Reminder or Save for later
--   sent_to   where a sent note went: calendar:<plan id>, money:<item id>,
--             people:<person id> or fitness:<to-try id>
--   sorted_at when it left the Inbox (sent, kept or let go)
alter table brain.notes
  add column if not exists status    text,
  add column if not exists kept_as   text,
  add column if not exists sent_to   text,
  add column if not exists sorted_at timestamptz;

-- Calendar items can have people attached (catch-ups, events, routines).
--   people    person ids, semicolon-separated (p001;p015). Ticking the item off
--             updates last contact for everyone on it.
alter table brain.plan
  add column if not exists people text;

notify pgrst, 'reload schema';
