# Supabase: setup

The Brain runs on Supabase (switched over 8 Nov 2026): every device uses it unless that device has picked **Google Sheet (archive)** in Settings. The Sheet is the archive, kept up to date by **Copy Supabase → Sheet** (weekly). Copy Sheet → Supabase is gone, so the archive can never overwrite live data. The steps below are kept for reference (rebuilding, or a new device).

Project: `jcm-apps` (Sydney), `https://apeflgdzclpxiktaxyfk.supabase.co`. Tables live in the `brain` schema.

You never need the `service_role` key or the database password for any of this. Don't paste either one into a chat. If you later add Google sign-in, its **client secret** goes straight into Supabase, never into a chat either.

## First: is the project paused?

Free Supabase projects pause after about a week without use. If the dashboard shows **jcm-apps** as paused (or The Brain says it can't reach Supabase), restore it before anything else:

1. Open https://supabase.com/dashboard and click **jcm-apps**.
2. Click the green **Restore project** button, then wait a few minutes until the project opens.
3. Your tables, users and settings come back as they were. Check with **Settings → Check Sheet and Supabase match** in The Brain. You may need to sign in again on each device (the email link, or your email and password).
4. If there is no restore button and the dashboard says the project can't be restored, stop and ask Claude. The Sheet still has everything.

Using The Brain in Supabase mode counts as use, so once you've switched over this stops happening.

## 1. Create the tables (Supabase, 2 minutes)

1. Open https://supabase.com/dashboard and click the **jcm-apps** project.
2. Left sidebar: **SQL Editor**.
3. Click **+ New query** (top left).
4. Open [`01-schema.sql`](01-schema.sql) on GitHub, click the **Copy raw file** button (two squares, top right of the file), and paste it into the editor.
5. Click **Run** (bottom right). You should see "Success. No rows returned".
   - A **Potential issues detected** box will appear (destructive operations, tables without RLS). Click **Run and enable RLS** (green). Both warnings are false alarms: the script turns RLS on in a loop the checker can't read, and the "destructive" part only resets access rules on brand-new, empty tables.

## 2. Let the app reach the `brain` tables (Supabase, 1 minute)

Your project has auto-expose off, so the new schema has to be added by hand.

1. Open the **Data API** page: **Integrations → Data API** in the left sidebar (older screens: **Project Settings → Data API**).
2. Leave **Enable Data API** on, and click the **Settings** tab at the top.
3. Find **Exposed schemas**. Click the box and choose **brain**, so it shows next to `public`. (If `brain` isn't listed, step 1 hasn't run yet.)
4. Click **Save**.

If you can't find it, press **Ctrl+K** (Cmd+K on a Mac) in the dashboard and type `Exposed schemas`.

## 3. Point sign-in links at The Brain (Supabase, 1 minute)

1. Left sidebar: **Authentication**, then **URL Configuration**.
2. **Site URL**: `https://jcm-book-library.github.io/the-brain/` then **Save**.
3. **Redirect URLs**: click **Add URL**, enter `https://jcm-book-library.github.io/the-brain/**`, click **Save URLs**.
4. Check email sign-in is on: **Authentication → Sign In / Providers → Email** should be enabled (it is by default). Leave its settings as they are.

(Supabase's built-in email can't be edited unless you connect your own email service, so the email carries a link only. That's why phones sign in with a password: see step 5.)

## 4. Merge the pull request

Merging adds the Supabase options to Settings. Nothing changes day to day: the page still uses the Sheet until you pick Supabase.

## 5. Sign in and copy (on the live page, 3 minutes)

> This step describes the original move from the Sheet. That is done (see **Good to know**), and **Copy Sheet → Supabase** is now hidden, so only the sign-in part is needed today.

1. Open https://jcm-book-library.github.io/the-brain/ and make sure it's connected to Google as usual.
2. Click **Settings**. In the Supabase box, type your email and click **Email me a sign-in link**.
3. Open the email from Supabase **on the same device and browser** and click the link. You come back to the page with Settings open, saying "Signed in to Supabase as …".
4. Click **Copy Sheet → Supabase**, then click it again when it says **Replace Supabase copy?**.
5. Wait for "Copied N rows and checked them: Supabase matches your Sheet." The copy reads your Sheet, writes Supabase, then reads Supabase back and compares every row.

Your laptop needs the email link once; your phone signs in with a password (see below). After that each device stays signed in. Supabase's built-in email sends only a few emails an hour, so if one doesn't arrive, wait rather than pressing the button repeatedly.

While **Where your data lives** is set to Google Sheet, this button copies Sheet → Supabase and replaces whatever is in Supabase. Once you switch to Supabase it turns round (see step 7), so it can never overwrite the source you're working in.

### Sign in on your phone: set a password

A phone's home-screen app keeps its own storage, separate from Safari, so an emailed link signs in the wrong place. A password works inside the app.

1. On the laptop, signed in to Supabase: **Settings → New password → Set password**. Use 12 or more characters: a few random words strung together is easy to remember and hard to guess. Keep it in a password manager. The Brain never stores it.
2. On the phone: **Settings**, type your email, type the password, **Sign in with password**. Then choose **Supabase** under *Where your data lives* and **Save & connect**.
3. After that you stay signed in on that device until you press **Sign out of Supabase**.

A phone's home-screen app signs in once, with the password, and stays signed in. It keeps its own storage, so it doesn't share the sign-in with Safari or with other home-screen apps; a browser tab on the same phone as The Library does (see "Sign-in is shared with The Library" below).

### Check where things stand

Any time you're unsure, open **Settings** (signed in to Supabase and Google) and click **Check Sheet and Supabase match**. It only reads. It lists every tab with its row count in each place, and says in plain words what differs ("3 only in the Sheet", "2 cells differ"). If you've been working in the Sheet, copy Sheet → Supabase; if you've been working in Supabase, copy Supabase → Sheet.

## 6. Lock the door (Supabase, 1 minute)

Do this straight after your first sign-in, so no one else can create an account.

1. **Authentication → Users**: check you are the only user listed.
2. **Authentication → Sign In / Providers**: at the top, switch **Allow new users to sign up** off, then **Save**. (Keep the **Email** provider on: that's how you sign in.)

Even without this, other accounts couldn't see your data: Row Level Security only shows each signed-in person their own rows, and signed-out visitors get nothing. Turning sign-ups off just keeps strangers out entirely.

## 7. Try it

- **Settings → Where your data lives → Supabase → Save & connect.** The status shows "Supabase · <time>".
- Settings, Routine, Goals and Links are edited on the **Setup** tab (in either mode), so you don't need the Sheet or the Supabase dashboard for them.
- Each device remembers its own choice.

### Backing up to the Sheet, and going back

In Supabase mode the copy button reads **Copy Supabase → Sheet**. Use it weekly as a backup, and before going back to the Sheet:

1. **Settings → Copy Supabase → Sheet.** It lists what will change in each tab (cells changed, rows added, rows removed) and writes nothing yet.
2. Click **Write these to the Sheet**. It first makes a hidden backup of each tab it will change (e.g. `Plan backup 2026-10-21`, newest 3 kept per tab), then writes only the cells that differ, then reads the Sheet back and checks it matches Supabase.
3. To go back: set **Where your data lives** to **Google Sheet** and **Save & connect**. Nothing is missing.

To see the hidden backups: in the Sheet, **View → Hidden sheets**, or the ☰ list of tabs at the bottom left.
- You stay signed in to Supabase on each device until you click **Sign out of Supabase** in Settings. That also signs you out of The Library on the same device (see the next section).

Optional check: SQL Editor → New query → paste [`02-check.sql`](02-check.sql) → Run. It lists each table's row count and confirms RLS is on.

## Later, optional: add Google sign-in

Needs Google Cloud, which asks you to verify on your tablet. Sign-in with Google then works beside email and finds the same account, as long as it's the same email address.

**In Google Cloud (5 minutes)**

1. Open https://console.cloud.google.com, signed in as the account that owns the book library's sign-in. Check the project picker (top left) shows the same project.
2. Left menu: **APIs & Services → Credentials** (newer screens: **Google Auth Platform → Clients**).
3. Click **+ Create credentials → OAuth client ID** (or **+ Create client**).
4. Application type: **Web application**. Name: `Supabase sign-in`.
5. **Authorized JavaScript origins**: **+ Add URI**, `https://jcm-book-library.github.io`
6. **Authorized redirect URIs**: **+ Add URI**, exactly `https://apeflgdzclpxiktaxyfk.supabase.co/auth/v1/callback`
7. Click **Create**. Keep the box with the **Client ID** and **Client secret** open. (Google shows the secret once; if lost, open the client and click **Add secret**.)

If the Google sign-in screen is in **Testing** mode, your account must be under **Audience → Test users**. It already is if the book library's sign-in works.

**In Supabase (2 minutes)**

1. **Authentication → Sign In / Providers → Google**, switch **Enable Sign in with Google** on.
2. Paste the **Client ID** into **Client IDs** and the **Client secret** into **Client Secret (for OAuth)**. Click **Save**.
3. Then in The Brain's Settings, **Sign in with Google** works too.

Tip while you're in Google: add a backup way to verify (myaccount.google.com → **Security** → recovery phone or **backup codes**) so a missing tablet doesn't lock you out again.

## Sign-in is shared with The Library

The Brain and The Library both live on `jcm-book-library.github.io`, so in the same browser on the same device they share one Supabase sign-in (browser storage key `jcm-sb-session`). Sign in to either one and the other is signed in too.

- **Signing out signs out both.** Settings says so next to **Sign out of Supabase**: "This signs you out of every jcm-book-library app on this device."
- **Already signed in to The Brain?** Nothing to do. The first time the new version opens, it moves the old Brain-only sign-in to the shared one, so you stay signed in.
- **Refreshing is shared too.** Supabase replaces the refresh token each time, so two apps refreshing at the same moment could sign each other out. The apps take turns (a browser lock named `jcm-sb-refresh`), and each checks whether the other has already refreshed. If a refresh is refused but the other app has already stored a newer sign-in, it keeps that one instead of signing you out.
- **A phone home-screen app** keeps its own storage, separate from Safari and from other home-screen apps, so it signs in once with the password (above) and stays signed in.

## Pages from The Library

The Library logs your reading in Supabase. When The Brain is using Supabase, it also reads the view `shared.activity` (only the rows where `app` is `books`; Row Level Security still applies, so it is only your own) and adds up the pages for each day.

- Wherever a day's pages are shown or counted (Home average, Fitness month, year table, trend chart, Sunday review), The Brain uses the pages you typed in the Log if there are any, otherwise the pages from The Library. A day with no Log row still counts with its Library pages.
- The Log form shows only what you typed. If the Pages box is blank and The Library has pages for that day, the box shows them greyed out ("34 from The Library"). Saving with it blank leaves it blank, so The Library's pages keep applying. Type a number to override them.
- Library pages are only ever read. They are never written to the Log, the Sheet or Supabase, and are not part of **Check** or the copy buttons. In Google Sheet mode they are not used.
- If the view can't be read (for example it hasn't been set up yet), The Brain carries on with typed pages only and writes one warning in the browser console. No error is shown.
- Where a day's pages come from The Library, hovering over them shows "From The Library".

## Good to know

- Free projects pause after about a week with no use. Opening The Brain in Supabase mode counts as use. See **First: is the project paused?** at the top for how to restore one.
- Switch-over: done on 8 Nov 2026. Supabase is the default on every device, the Sheet is the archive, and Copy Sheet → Supabase is hidden. Check and the weekly Copy Supabase → Sheet remain.

## Live sync between devices (Supabase, 1 minute)

With this on, a save on your phone shows on the laptop within a second or two, without pressing Refresh (and the other way round).

1. In the **jcm-apps** project, open **SQL Editor** and click **+ New query**.
2. Copy [`04-realtime.sql`](04-realtime.sql) (the **Copy raw file** button on GitHub), paste it in and click **Run**.
3. The result should list nine tables: goals, links, lists, log, notes, people, plan, routine, settings.
4. Reload The Brain. When live sync is on, the green dot next to "Supabase ·" gets a soft ring; hover it to see "Live sync on".

Before you run it, the app works exactly as it does now, just without the ring. It also reloads by itself when you come back to the tab after a minute or more away.

## Life Hub, drop 1 (Supabase, 1 minute)

Adds the few columns the new Life Hub page needs for Notes and Calendar. The Brain carries on exactly as before: it never reads or writes these columns, and Check and Copy Supabase → Sheet ignore them.

1. Open https://supabase.com/dashboard and click **jcm-apps** (restore it first if it's paused, see the top of this page).
2. Left sidebar: **SQL Editor**, then **+ New query**.
3. Open [`06-life-hub-drop1.sql`](06-life-hub-drop1.sql) on GitHub, click **Copy raw file**, paste it into the editor and click **Run**. You should see "Success. No rows returned".
4. Nothing else to do: the `brain` schema is already exposed and the access rules don't change.

Safe to run again. What it adds:

- `notes`: `status` (empty = Inbox, `kept`, `sent`, `gone`), `kept_as` (Ideas, Reminder or Save for later), `sent_to` (where a sent note went) and `sorted_at`.
- `plan`: `people`, the person ids attached to a calendar item.

## Life Hub, drop 2 (Supabase, 2 minutes)

Adds the tables for Money, Family & Friends and Fitness in the Life Hub. The Brain never reads them, and Check and Copy Supabase → Sheet never see them, so the Google Sheet is untouched.

1. Supabase: **SQL Editor**, then **+ New query** (as above).
2. Open [`07-life-hub-drop2.sql`](07-life-hub-drop2.sql) on GitHub, click **Copy raw file**, paste it into the editor and click **Run**. The result lists five tables, each with `rls_on` = true.
3. Your data (the buy list and the step history from 2020) comes in a separate file that is not in this repository. Paste it into a new query and click **Run** once, after step 2. It lists how many rows each table holds (buys 122, fitness_history 2192). Running it twice changes nothing.

Safe to run again. What it adds (every table keeps RLS on with the "own rows" policy, nothing for anon):

- `buys`: the Money buy list (item, category, stage Idea / Researched / Slotted / Bought, project, price, needed by, waiting for, link, note, plan it, ★ on the calendar, bought on).
- `payments`: known payments the Money plan works around (amount, date, from savings).
- `routes`: walking routes (steps, km, last walked).
- `activities`: other activities (done, with a date) and the To try list (try).
- `fitness_history`: daily steps, km, active minutes and pages from before the Log. Read-only in the app; where the Log has a day, the Log wins.

Family & Friends needs no new columns: its rhythm is `people.see_every_days` (7 weekly, 90 a few times a year, 0 ad hoc).

## Life Hub, Staples (Supabase, 1 minute)

Adds one column so Money can keep staples apart. (File 08 was the one-off data import, sent separately.)

1. Supabase: **SQL Editor**, then **+ New query**.
2. Open [`09-life-hub-staples.sql`](09-life-hub-staples.sql) on GitHub, click **Copy raw file**, paste it into the editor and click **Run**. The result shows one row: `staple | boolean | NO`.

Safe to run again. It adds `buys.staple` (true or false, default false); RLS and the "own rows" policy on `buys` are unchanged. Until it is run, Keep as staple says which file to run.
