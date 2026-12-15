# The Brain: notes for Claude

**Read the house rules first:** [HOUSE-RULES.md](https://github.com/jcm-book-library/control-room/blob/main/HOUSE-RULES.md) in `control-room`. The notes below are this repo's own; where they are more specific, they win.

## This repo

- One file, `index.html`, no build step (plus `apple-touch-icon.png`, the 180px home-screen icon: the blue lens eye on the navy grid). Live: https://jcm-book-library.github.io/the-brain/ (from `main`).
- Layout rule from the owner: keep everything as symmetrical as possible. Fixed-size cards sit in equal-width pairs or rows (a test checks the Home pairs); anything that can grow (Upcoming lists, the next 6 days) takes a full-width row of its own.
- The ★ event marker lives in the Plan `Type` text (trailing ★). Use `hasStar` / `plainType` / `withStar` / `calEvent`, never read `type` raw, so a real column can replace it later.
- Data: the Google Sheet (tabs in README) or (the default, switched over 8 Nov 2026) the `brain` schema of the `jcm-apps` project. The data layer is `refresh` / `addRows` / `updateRow` / `deleteRow`; each branches on `useSb()`. Screens never call either backend directly.
- Tests: `tools/test.js` (Sheets mode), `tools/test-supabase.js` (Supabase mode), `tools/test-copyback.js` (Supabase → Sheet copy) and `tools/test-hub.js` (Life Hub), all against fakes. Run all four before every push.
- Supabase → Sheet copy (`diffTabs` / `copyToSheet` / `backupTabs`) is the app's only bulk write to the Sheet: preview first, hidden dated backup tab per changed tab (newest 3 kept), cell-level writes, re-check before writing, read-back after. Change it with care and keep its test passing.

## Supabase

- Switched over (8 Nov 2026): Supabase is the default on every device unless it has chosen the Sheet, which is now the archive. Copy Sheet → Supabase is hidden and refuses (tests reach it with `window.__TEST_SHEET_COPY__`); Check and the weekly Copy Supabase → Sheet stay, following the rules above.
- Schema changes go in a new numbered file in `supabase/` that the owner pastes into the SQL Editor. Every table keeps RLS on with the "own rows" policy and no grants to `anon`.
- Sign-in is shared by every jcm-book-library app: one session under `jcm-sb-session` (the old `brain-sb-session` is moved over once at startup), token refresh inside the `jcm-sb-refresh` Web Lock with the stored session re-read first (`sb.token`, same logic as The Library's `sb`). Signing out signs out all of them; keep the note beside the button.
- Pages from The Library: in Supabase mode `sbReadFeed()` reads the view `shared.activity` (`app=eq.books`, header `Accept-Profile: shared`) into `state.feed` (date to pages), read-only. `state.data.Log` stays exactly what was typed; use `pagesOf` / `pagesOn` / `statLog()` wherever pages are READ for display or stats, and never write feed values (Log, Sheet, `diffTabs`, `sbKey`, Check, Copy). A failed read leaves `state.feed` empty with one `console.warn`.
- Workouts (Fitness tab): four Supabase-only tables from `supabase/05-workouts.sql` (`exercises`, `workout_routines`, `workout_sessions`, `workout_sets`), mapped in `SBW` and read into `state.data.Exercises/Routines/Sessions/Sets`. They are never in `TABS` or `SBT`, so Check and Copy Supabase → Sheet never see them; keep it that way (a test checks). The app seeds the exercise library and the Morning/Afternoon routines on first open. A session in progress lives in localStorage `brain-workout-draft` and is written (one POST to sessions, one to sets) only on Save. Treadmill steps are never written to the Log.
- Never ask for, store or use the `service_role` key or the database password. Claude can't reach the project from the cloud sandbox (proxy blocks it), so the owner runs SQL and the copy in their browser.

## Life Hub (`hub.html` + `hub/*.js`)

- The new app replacing The Brain, built in two drops (design and Build plan: the "Life Hub: design decisions" doc). Drop 1: shell, Today, Notes, phone quick-add (`hub.html#add`), Calendar. Drop 2: Family & Friends, Money, Fitness.
- No build step; code split per section: `hub/core.js` (sign-in, data layer, shell, search), `hub/today.js` (Today, quick-add, the shared event and day-log forms), `hub/notes.js`, `hub/calendar.js`. Each section declares `views[key] = { tables, feed, draw }`.
- Same Supabase project, `brain` schema and shared sign-in as The Brain (same `sb` code). Supabase only: no Sheet mode, no copy.
- Rows are kept with their table column names in `hub.rows[table]`. Saves go through `hub.add` / `hub.patch` / `hub.del` with `return=representation` and update rows in place: nothing reloads after a save.
- Notes: empty `status` = Inbox (every note from The Brain starts there); sorting sets `status` kept (`kept_as` Ideas / Reminder / Save for later), sent (`sent_to` section:id) or gone. Notes are never deleted. Columns from `supabase/06-life-hub-drop1.sql`.
- Pages from The Library are read (`hub.needFeed`) and shown, never written. The ★ marker rule above applies here too.
- Calendar: Weeks / Months / Year with the Add panel (`hub/calendar.js`). Items have a Kind (`kindOf` / `kindFields` in `hub/today.js`) that maps onto the existing type text and category: Event = ★, Away = type Travel, Catch-up = type Catch up, the rest = category; an unchanged kind leaves type and category alone. People attached to an item go in `plan.people` as semicolon-separated person ids. Victorian public holidays are worked out in code (`holidays(year)`), not stored; the AFL Grand Final eve holiday is left out because its date is set each year.
- Look: Roboto, white page, navy sidebar `#16213a` with blue `#2f5fb3` for the active item, no boxed sections, no helper text. Same symmetry rule as The Brain.
