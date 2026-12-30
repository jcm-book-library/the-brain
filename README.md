# The Brain

A week planner and daily log. Data lives in Supabase (the `jcm-apps` project, schema `brain`); the Google Sheet is kept as an archive and is copied from Supabase weekly. One page (`index.html`), no build step, hosted on GitHub Pages.

## How it works
- You sign in in the browser (see the Supabase section below). The page reads and writes Supabase directly. A device can still choose the Sheet, in which case it goes through the Google Sheets API with a Google sign-in.
- No personal data is stored in this repo. Everything loads from Supabase (or the Sheet) after sign-in.
- The sheet link and OAuth Client ID are saved in your browser (Settings). The Client ID is picked up from the book library automatically when both run on `jcm-book-library.github.io`.
- Weather comes from Open-Meteo (no key needed).
- **Tabs:** Home (countdowns, top headlines, weather, average steps and pages, quick add, today, next 6 days), Upcoming (month calendar of events, any day's full list, events coming up), Paper, Fitness (monthly progress, log, year to date), Family & Friends, Notes (notes and lists) and Setup (routine, goals, links, app settings).
- **Events:** the ★ on an item marks it as an event, which puts it on the Upcoming calendar. Multi-day items and planned catch-ups always show. The ★ is stored as a trailing ★ on the Plan tab's **Type** cell (for example `Gym ★`), so no column was added; the app strips it when showing the type.
- The Home headlines are read from the paper's page (the same site), so they need no setup.
- The **Paper** tab shows [The Overnight Sentinel](https://jcm-book-library.github.io/daily-paper/) inside the page. To point it somewhere else, add a `paper_url` row to the sheet's Settings tab.

## Supabase
The data lives in Supabase (project `jcm-apps`, schema `brain`); switched over on 8 Nov 2026. A device can still pick **Google Sheet (archive)** in **Settings → Where your data lives**. Settings also has sign-in (email and password, which works in a home-screen app, or an emailed link), *Check* (reads both and says what differs) and *Copy Supabase → Sheet*, the weekly backup: it previews the changes, makes hidden dated backup tabs (`Plan backup 2026-10-21`, newest 3 per tab), writes only the cells that differ, and checks the result. Copy Sheet → Supabase is gone, so the archive can't overwrite live data. Settings, Routine, Goals and Links are edited on the **Setup** tab.

- **Shared sign-in:** The Brain and The Library share one Supabase sign-in on this device, so signing out of one signs out both.
- **Pages from The Library:** in Supabase mode, a day's pages you haven't typed come from The Library (read-only, hover shows "From The Library"); typed pages always win.
- **Workouts:** the Fitness tab's routines, exercise library, gym screen and records live only in Supabase (`supabase/05-workouts.sql`); they are not copied to the Sheet. A session in progress is kept on the device until you save it.
- Setup steps, click by click: [`supabase/SETUP.md`](supabase/SETUP.md)
- Tables and access rules: [`supabase/01-schema.sql`](supabase/01-schema.sql). Row Level Security lets only the signed-in owner read or write their rows; signed-out visitors get nothing. The publishable key in `index.html` is meant to be public.
- Each table mirrors a sheet tab, plus `row_id` (the app's handle on a row), `user_id` and `updated_at`.

## Sheet tabs
| Tab | Columns |
|---|---|
| Plan | ID, Date, End, Time, Title, Category, Type, Done, Countdown, Notes |
| Routine | Day, Category, Time, Title, Active |
| Log | Date, Steps, KM, Active mins, Pages, Max °C, Min °C, Mood, Note |
| Goals | Year, Month, Steps, KM, Active mins, Pages |
| People | ID, Name, Birthday, Last seen, To see, See every (days), Notes, Groups, Links, Next catch-up, Time, Catch-up plan, Plan ID |
| Lists | ID, List, Item, Status, Added, Notes |
| Notes | ID, Date, Topic, Note |
| Links | Name, Category, URL, Pin, Order, Notes |
| Settings | Key, Value, Notes |

Birthdays saved without a year are stored as 1904 (for example 1904-10-17); the page hides that year. The sheet's Birthday column shows day and month only.

People: **Groups** is a comma-separated list (for example `IV, HFP`). **Links** connects people as `ID:Relationship`, separated by semicolons (for example `p008:Partner; p016:Parent of`). A link only needs to be on one person; the other side shows it in reverse. A planned catch-up also creates an item on the Plan tab; **Plan ID** keeps the two in step, so change or remove catch-ups from the Family & Friends tab on the page.

Keep the column order. Rows can be added, edited or sorted by hand in the sheet; the page finds rows by ID.

## Life Hub

`hub.html` (live at https://jcm-book-library.github.io/the-brain/hub.html once merged) is the new everyday app, built on the same Supabase data and sign-in. `hub.html#add` is the phone quick-add page: add it to the home screen. Run `supabase/06-life-hub-drop1.sql`, `supabase/07-life-hub-drop2.sql` and `supabase/09-life-hub-staples.sql` once first (see `supabase/SETUP.md`).

Sections: Today (with Tomorrow → on open items), Calendar (tap a day for everything on it), Money (buy list by category and project, a Plan that spaces marked buys across the next pays, and Staples), Family & Friends (birthdays, who is due for contact, planned catch-ups, people, the year of birthdays), Fitness (log a day, this month against goals, history from 2020, workouts, walking routes, other activities) and Notes.

## Testing
Four suites run the pages in headless Chromium against fakes. Each takes a directory for its screenshots, and all four should pass before every push:

```
NODE_PATH=$(npm root -g) node tools/test.js /tmp/shots
NODE_PATH=$(npm root -g) node tools/test-supabase.js /tmp/shots
NODE_PATH=$(npm root -g) node tools/test-copyback.js /tmp/shots
NODE_PATH=$(npm root -g) node tools/test-hub.js /tmp/shots
```

- `tools/test.js`: the whole app in Sheets mode, against a fake in-memory Sheets API.
- `tools/test-supabase.js`: the app in Supabase mode, against a fake Supabase.
- `tools/test-copyback.js`: the Supabase to Sheet copy (preview, backups, cell-level writes, read-back).
- `tools/test-hub.js`: the Life Hub page (sign-in, Today and Tomorrow →, Notes inbox and sorting, Calendar and its day panel, DD/MM/YYYY date fields, Money with its plan maths and Staples, Family & Friends, Fitness, quick-add, phone widths), against a fake Supabase. Its page clock is pinned to 14 Oct 2026.

`test.js` can be pinned to a date to check weekday, month-end and year-end behaviour: `BRAIN_TEST_DATE=2026-12-31 NODE_PATH=$(npm root -g) node tools/test.js /tmp/shots`. Without it, the tests use today's date.
