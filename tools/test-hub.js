// Headless test for the Life Hub page (hub.html + hub/*.js) against a fake Supabase (auth + PostgREST) via page.route.
// Run: NODE_PATH=$(npm root -g) node tools/test-hub.js <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || __dirname;
const SBU = 'https://apeflgdzclpxiktaxyfk.supabase.co';
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = new Date(), T = iso(today);
const add = n => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (email = 'me@example.com') => 'x.' + b64u({ email, sub: 'u1' }) + '.y';
const GOOD = jwt(), FRESH = jwt() + 'f';
const TABLES = ['plan', 'routine', 'log', 'goals', 'people', 'lists', 'notes', 'links', 'settings', 'exercises', 'workout_routines', 'workout_sessions', 'workout_sets'];

const log = [], errors = [];
const check = (name, ok, extra) => log.push((ok ? 'PASS ' : 'FAIL ') + name + (!ok && extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));

function world() {
  const w = { sb: {}, calls: [], nextId: 1, refreshes: 0, logouts: 0, activity: [], shared: [] };
  TABLES.forEach(t => { w.sb[t] = []; });
  w.insert = (t, o) => { const r = { row_id: w.nextId++, ...o }; w.sb[t].push(r); return r; };
  return w;
}
function seed(w) {
  w.insert('plan', { id: 'e1', date: T, end_date: null, time: '07:00', title: 'Morning walk', category: 'Fitness', type: 'Routine', done: false, countdown: false, notes: '' });
  w.insert('plan', { id: 'e2', date: T, end_date: null, time: '', title: 'Office', category: 'Work', type: 'Routine', done: true, countdown: false, notes: '' });
  w.insert('plan', { id: 'e3', date: add(2), end_date: null, time: '15:00', title: 'Dentist', category: 'Other', type: '', done: false, countdown: false, notes: '' });
  w.insert('plan', { id: 'e4', date: add(20), end_date: null, time: '19:00', title: 'Concert', category: 'Social', type: 'Event ★', done: false, countdown: false, notes: 'Bring earplugs' });
  w.insert('plan', { id: 'e5', date: add(40), end_date: add(75), time: '', title: 'Overseas trip', category: 'Other', type: 'Travel', done: false, countdown: true, notes: '' });
  w.insert('plan', { id: 'e6', date: add(200), end_date: null, time: '', title: 'Far away event', category: 'Other', type: 'Event ★', done: false, countdown: false, notes: '' });
  w.insert('log', { date: add(-1), steps: 12000, km: 8, active_mins: 60, pages: null, max_c: null, min_c: null, mood: 'G', note: '' });
  w.insert('goals', { year: today.getFullYear(), month: today.getMonth() + 1, steps: 10000, km: 7, active_mins: 60, pages: 30 });
  w.insert('people', { id: 'p1', name: 'Sam', birthday: '1990-' + add(3).slice(5), last_seen: null, to_see: false, see_every_days: null, notes: '', groups: 'IV', links: '' });
  w.insert('people', { id: 'p2', name: 'Jo', birthday: null, notes: 'Loves hiking', groups: '', links: '' });
  w.insert('notes', { id: 'n1', date: add(-5), topic: 'Ideas', note: 'Old idea from The Brain', links: null, color: null, pos: null });
  w.insert('notes', { id: 'n2', date: add(-1), topic: '', note: 'Book the car service', links: null, color: null, pos: null });
  w.insert('notes', { id: 'n3', date: add(-30), topic: '', note: 'Kept already', status: 'kept', kept_as: 'Reminder' });
  w.insert('settings', { key: 'payday_anchor', value: add(5), notes: '' });
  w.insert('settings', { key: 'payday_every', value: '14', notes: '' });
  w.activity.push({ date: add(-1), app: 'books', amount: 40, logged_at: add(-1) + 'T10:00:00Z' }, { date: T, app: 'books', amount: 25, logged_at: T + 'T10:00:00Z' });
}

const FILES = { '/hub.html': 'hub.html', '/hub/core.js': 'hub/core.js', '/hub/today.js': 'hub/today.js', '/hub/notes.js': 'hub/notes.js', '/hub/calendar.js': 'hub/calendar.js' };
async function install(page, w) {
  await page.route('https://brain.test/**', r => {
    const p = new URL(r.request().url()).pathname, f = FILES[p];
    if (!f) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html', body: fs.readFileSync(path.join(ROOT, f), 'utf8') });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
  await page.route(/api\.open-meteo\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: { time: [T], temperature_2m_max: [27.2], temperature_2m_min: [14], precipitation_probability_max: [5], weathercode: [0] } }) }));
  await page.route(SBU + '/**', async r => {
    const req = r.request(), u = new URL(req.url()), method = req.method(), h = req.headers();
    const json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') { const b = JSON.parse(req.postData());
      return b.password === 'right' && b.email === 'me@example.com' ? json({ access_token: GOOD, refresh_token: 'rtP', expires_in: 3600 }) : json({ msg: 'Invalid login credentials' }, 400); }
    if (u.pathname === '/auth/v1/token') { w.refreshes++; return json({ access_token: FRESH, refresh_token: 'rt2', expires_in: 3600 }); }
    if (u.pathname === '/auth/v1/logout') { w.logouts++; return r.fulfill({ status: 204, body: '' }); }
    if (u.pathname === '/rest/v1/activity') {
      w.shared.push({ method, headers: h });
      if (h['accept-profile'] !== 'shared' || method !== 'GET') return json({ message: 'no' }, 405);
      return json(w.activity.filter(x => x.app === 'books').map(x => ({ date: x.date, amount: x.amount })));
    }
    const m = u.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (!m || !w.sb[m[1]]) return json({ message: 'no such table' }, 404);
    const t = m[1], q = u.searchParams;
    w.calls.push({ method, table: t, query: u.search, body: req.postData() ? JSON.parse(req.postData()) : null, headers: h });
    if (h['accept-profile'] !== 'brain' || h['content-profile'] !== 'brain' || h.apikey !== 'sb_publishable_AHVRXW-Zi3lLaHilBab1Sg_fPzPvWcg') return json({ message: 'wrong headers' }, 406);
    if (!/^Bearer /.test(h.authorization || '')) return json({ message: 'no token' }, 401);
    const filt = rows => { const f = q.get('row_id'); if (!f) return rows; const v = Number(f.split('.')[1]); return rows.filter(x => x.row_id === v); };
    if (method === 'GET') { const off = Number(q.get('offset') || 0), lim = Number(q.get('limit') || 1000); return json(w.sb[t].slice().sort((a, b) => a.row_id - b.row_id).slice(off, off + lim)); }
    const rep = (h.prefer || '').includes('representation');
    if (method === 'POST') { const made = req.postDataJSON().map(o => w.insert(t, o)); return rep ? json(made, 201) : r.fulfill({ status: 201, body: '' }); }
    if (method === 'PATCH') { const hit = filt(w.sb[t]); hit.forEach(x => Object.assign(x, req.postDataJSON())); return json(hit); }
    if (method === 'DELETE') { const hit = filt(w.sb[t]); w.sb[t] = w.sb[t].filter(x => !hit.includes(x)); return json(hit); }
    return json({}, 405);
  });
}
const ses = (at = GOOD, exp = Date.now() + 3600e3) => ({ 'jcm-sb-session': { at, rt: 'rt1', exp, email: 'me@example.com' } });
async function scenario(browser, name, { init = ses(), vp = { width: 1280, height: 900 }, url = 'https://brain.test/hub.html', setup = seed, run }) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text()); });
  const w = world(); if (setup) setup(w);
  await install(page, w);
  await page.addInitScript(i => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); Object.entries(i).forEach(([k, v]) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))); }, init);
  try { await page.goto(url); await run(page, w); } catch (e) { check(name + ' ran without throwing', false, String(e.message).slice(0, 300)); }
  await ctx.close();
}
const writes = w => w.calls.filter(c => c.method !== 'GET');
const gets = w => w.calls.filter(c => c.method === 'GET').length;
const noScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const ready = page => page.waitForSelector('main h1', { timeout: 8000 });

(async () => {
  const b = await chromium.launch();

  await scenario(b, 'signed out', { init: {}, run: async (page, w) => {
    await page.waitForSelector('#signin:not([hidden])');
    check('signed out: sign-in shown, app hidden', await page.locator('#app').isHidden());
    check('signed out: no data calls', w.calls.length === 0, w.calls.length);
    await page.fill('#siEmail', 'me@example.com'); await page.fill('#siPw', 'wrong'); await page.click('#pwForm button');
    await page.waitForFunction(() => /didn't match/.test(document.getElementById('siMsg').textContent));
    check('signed out: wrong password says so', true);
    await page.fill('#siPw', 'right'); await page.click('#pwForm button'); await ready(page);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('jcm-sb-session')));
    check('sign-in: shared session saved under jcm-sb-session', s && s.rt === 'rtP' && s.email === 'me@example.com', s);
    check('sign-in: Today shown', (await page.locator('main h1').innerText()).length > 5);
  } });

  await scenario(b, 'old session moved', { init: { 'brain-sb-session': { at: GOOD, rt: 'rtOld', exp: Date.now() + 3600e3, email: 'me@example.com' } }, run: async (page) => {
    await ready(page);
    const st = await page.evaluate(() => [localStorage.getItem('brain-sb-session'), JSON.parse(localStorage.getItem('jcm-sb-session') || 'null')]);
    check('old Brain session moved to the shared key', st[0] === null && st[1] && st[1].rt === 'rtOld', st);
  } });

  await scenario(b, 'today', { run: async (page, w) => {
    await page.waitForSelector('section[aria-label="Today"] .row');
    const todayTxt = await page.locator('section[aria-label="Today"]').innerText();
    check('today: today\'s plan items listed', todayTxt.includes('Morning walk') && todayTxt.includes('Office') && todayTxt.includes('7am'), todayTxt);
    check('today: done item shows ticked', await page.locator('section[aria-label="Today"] .row.done').count() === 1);
    const six = await page.locator('section[aria-label="Next 6 days"] .day').allInnerTexts();
    check('next 6 days: six columns, dentist and birthday placed', six.length === 6 && six[1].includes('Dentist') && six[2].includes('Sam birthday'), six);
    const up = await page.locator('section[aria-label="Coming up"]').innerText();
    check('coming up: ★ event, trip, payday and birthday; nothing past four months', up.includes('Concert') && up.includes('Overseas trip') && up.includes('Pay day') && up.includes('Sam birthday') && !up.includes('Far away') && !up.includes('Dentist'), up);
    check('coming up: Away and Event tags', up.includes('Away') && up.includes('Event'), up);
    await page.waitForFunction(() => /27° Clear/.test(document.querySelector('main .head').textContent));
    check('weather: today\'s high shown', true);
    check('pairs: Daily record and This month sit side by side at equal width', await page.evaluate(() => { const s = [...document.querySelectorAll('.pair > .sec')].map(x => x.getBoundingClientRect()); return s.length === 2 && Math.abs(s[0].width - s[1].width) < 2 && Math.abs(s[0].top - s[1].top) < 2; }));
    const month = await page.locator('section[aria-label="This month"]').innerText();
    check('this month: steps, pages (from The Library), active minutes against goals', /Steps/.test(month) && /goal 10,000/.test(month) && /Pages/.test(month) && /goal 30/.test(month), month);
    check('pages: today\'s pages from The Library shown in the record', /Pages read: 25 · from The Library/.test(await page.locator('#logForm').innerText()));
    check('nav: counts for Calendar and Notes', /Calendar\s*1 today/.test(await page.locator('#navList').innerText()) && /Notes\s*2/.test(await page.locator('#navList').innerText()), await page.locator('#navList').innerText());
    await page.screenshot({ path: path.join(OUT, 'shot-hub-today.png'), fullPage: true });

    const g0 = gets(w);
    await page.locator('section[aria-label="Today"] input[type=checkbox]').first().check();
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Today"] .row.done').length === 2);
    const pw = writes(w).pop();
    check('tick: one PATCH setting done on that row only', pw.method === 'PATCH' && pw.table === 'plan' && /row_id=eq\.1$/.test(pw.query) && JSON.stringify(pw.body) === '{"done":true}', pw);
    check('tick: no reload after save', gets(w) === g0, [g0, gets(w)]);

    await page.fill('#cap', 'Laneway in March'); await page.click('#capForm button');
    await page.waitForFunction(() => /Notes\s*3/.test(document.getElementById('navList').innerText));
    const nw = writes(w).pop();
    check('capture: one POST to notes, Inbox (no status), dated today', nw.method === 'POST' && nw.table === 'notes' && nw.body[0].note === 'Laneway in March' && !('status' in nw.body[0]) && nw.body[0].date === T, nw.body);
    check('capture: box cleared, no reload', await page.inputValue('#cap') === '' && gets(w) === g0);

    await page.click('.mood[data-mood="F"]'); await page.fill('#logForm [name=steps]', '9,500'); await page.fill('#logForm [name=note]', 'Hot day');
    await page.click('#logForm button.btn');
    await page.waitForFunction(() => /Saved/.test(document.getElementById('toast').textContent));
    let lw = writes(w).pop();
    check('daily record: first save POSTs today\'s log row', lw.method === 'POST' && lw.table === 'log' && lw.body[0].date === T && lw.body[0].steps === 9500 && lw.body[0].mood === 'F' && lw.body[0].note === 'Hot day' && lw.body[0].km === null, lw.body);
    check('daily record: pages never written', !('pages' in lw.body[0]));
    await page.fill('#logForm [name=km]', '6.5'); await page.click('#logForm button.btn');
    await page.waitForFunction(n => document.querySelectorAll('#toast').length && window.__n !== n, 0);
    await page.waitForTimeout(300);
    lw = writes(w).pop();
    check('daily record: second save PATCHes the same row', lw.method === 'PATCH' && lw.table === 'log' && lw.body.km === 6.5 && !('pages' in lw.body), lw);
    check('only plan, notes and log were written', writes(w).every(c => ['plan', 'notes', 'log'].includes(c.table)), writes(w).map(c => c.table));
    check('The Library feed only read', w.shared.every(c => c.method === 'GET' && c.headers['accept-profile'] === 'shared'));
  } });

  await scenario(b, 'notes', { url: 'https://brain.test/hub.html#notes', run: async (page, w) => {
    await page.waitForSelector('.note');
    const inbox = await page.locator('section[aria-label="Inbox"]').innerText();
    check('notes: old Brain notes land in the Inbox, newest first', /Book the car service[\s\S]*Old idea from The Brain/.test(inbox) && !inbox.includes('Kept already'), inbox);
    const g0 = gets(w);
    const first = page.locator('.note').filter({ hasText: 'Old idea' });
    await first.locator('[data-keep]').click(); await page.click('[data-keepas="Ideas"]');
    await page.waitForSelector('section[aria-label="Just moved"]');
    let nw = writes(w).pop();
    check('keep: PATCH status kept, kept_as Ideas, sorted_at set', nw.method === 'PATCH' && nw.table === 'notes' && nw.body.status === 'kept' && nw.body.kept_as === 'Ideas' && !!nw.body.sorted_at, nw.body);
    await page.click('[data-undo="0"]');
    await page.waitForFunction(() => !document.querySelector('section[aria-label="Just moved"]'));
    nw = writes(w).pop();
    check('undo: puts status back to Inbox', nw.method === 'PATCH' && nw.body.status === null && nw.body.kept_as === null, nw.body);

    await page.locator('.note').filter({ hasText: 'Book the car service' }).locator('[data-send]').click();
    await page.waitForSelector('#sendForm');
    check('send to Calendar: form prefilled with the note', await page.inputValue('#sendForm [name=title]') === 'Book the car service');
    await page.fill('#sendForm [name=date]', add(9)); await page.fill('#sendForm [name=time]', '9am'); await page.check('#sendForm [name=star]');
    await page.click('#sendForm button.btn');
    await page.waitForFunction(() => /Calendar,/.test((document.querySelector('section[aria-label="Just moved"]') || {}).textContent || ''));
    const ws = writes(w), pp = ws[ws.length - 2], np = ws[ws.length - 1];
    check('send to Calendar: plan POST with date, time, ★', pp.method === 'POST' && pp.table === 'plan' && pp.body[0].date === add(9) && pp.body[0].time === '09:00' && pp.body[0].type === '★' && pp.body[0].title === 'Book the car service', pp.body);
    check('send to Calendar: note marked sent to that plan id', np.method === 'PATCH' && np.body.status === 'sent' && np.body.sent_to === 'calendar:' + pp.body[0].id, np.body);

    await page.locator('.note').filter({ hasText: 'Old idea' }).locator('[data-gone]').click();
    await page.waitForFunction(() => !/Old idea/.test(document.querySelector('section[aria-label="Inbox"]').textContent));
    check('let it go: PATCH status gone', writes(w).pop().body.status === 'gone');
    check('notes: nothing deleted', !w.calls.some(c => c.method === 'DELETE' && c.table === 'notes'));
    check('notes: no reload after saves', gets(w) === g0, [g0, gets(w)]); // the plan table is already loaded for the sidebar counts

    await page.fill('#jot', 'A new thought'); await page.click('#noteJot button');
    await page.waitForFunction(() => /A new thought/.test(document.querySelector('section[aria-label="Inbox"]').textContent));
    check('jot: lands in the Inbox', writes(w).pop().body[0].note === 'A new thought');
    await page.click('[data-ntab="kept"]');
    const kept = await page.locator('.kept').innerText();
    check('kept: three topics, kept note under Reminder', /IDEAS[\s\S]*REMINDER[\s\S]*Kept already[\s\S]*SAVE FOR LATER/i.test(kept), kept);
    check('kept: topics in an equal-width row', await page.evaluate(() => { const s = [...document.querySelectorAll('.kept > .sec')].map(x => x.getBoundingClientRect().width); return s.length === 3 && Math.max(...s) - Math.min(...s) < 2; }));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-notes-kept.png'), fullPage: true });
  } });

  await scenario(b, 'calendar', { url: 'https://brain.test/hub.html#calendar', run: async (page, w) => {
    await page.waitForSelector('.cday');
    check('calendar: dentist listed', (await page.locator('main').innerText()).includes('Dentist'));
    await page.click('[data-caladd]'); await page.fill('#calAdd [name=title]', 'Haircut'); await page.fill('#calAdd [name=date]', add(1)); await page.click('#calAdd button.btn');
    await page.waitForFunction(() => /Haircut/.test(document.querySelector('main').textContent) && !document.getElementById('calAdd'));
    check('calendar: add POSTs a plan row', writes(w).pop().body[0].title === 'Haircut');
    await page.locator('[data-caledit]').filter({ hasText: 'Dentist' }).click();
    await page.fill('#calEdit [name=title]', 'Dentist (moved)'); await page.click('#calEdit button.btn');
    await page.waitForFunction(() => /Dentist \(moved\)/.test(document.querySelector('main').textContent));
    const e = writes(w).pop();
    check('calendar: edit PATCHes that row', e.method === 'PATCH' && e.body.title === 'Dentist (moved)' && /row_id=eq\.3$/.test(e.query), e);
    page.once('dialog', d => d.accept());
    await page.locator('[data-caledit]').filter({ hasText: 'Haircut' }).click(); await page.click('[data-caldel]');
    await page.waitForFunction(() => !/Haircut/.test(document.querySelector('main').textContent));
    check('calendar: delete removes one row', writes(w).pop().method === 'DELETE' && !w.sb.plan.some(p => p.title === 'Haircut'));
  } });

  await scenario(b, 'search', { run: async (page) => {
    await ready(page);
    await page.fill('#q', 'hiking'); await page.waitForFunction(() => /Find: hiking/.test(document.querySelector('main').textContent));
    check('search: finds a person by their notes', (await page.locator('main').innerText()).includes('Jo'));
    await page.fill('#q', 'concert'); await page.waitForFunction(() => /Find: concert/.test(document.querySelector('main').textContent));
    check('search: finds a plan item', (await page.locator('main').innerText()).includes('Concert'));
    await page.click('[data-act="clearq"]'); await page.waitForFunction(() => !/Find:/.test(document.querySelector('main').textContent));
    check('search: clear goes back', true);
  } });

  await scenario(b, 'refresh', { init: ses(GOOD, Date.now() - 1000), run: async (page, w) => {
    await ready(page);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('jcm-sb-session')));
    check('expired token: refreshed once, new session kept', w.refreshes === 1 && s.at === FRESH && s.rt === 'rt2', [w.refreshes, s]);
  } });

  await scenario(b, 'sign out', { run: async (page, w) => {
    await ready(page);
    await page.click('[data-act="signout"]'); await page.waitForSelector('#signin:not([hidden])');
    check('sign out: session gone, logout sent', !(await page.evaluate(() => localStorage.getItem('jcm-sb-session'))) && w.logouts === 1);
  } });

  for (const vp of [{ width: 390, height: 844 }]) {
    await scenario(b, 'phone today', { vp, run: async (page) => {
      await page.waitForSelector('section[aria-label="Today"] .row');
      check('phone: Today has no horizontal scroll', await noScroll(page));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-today-390.png'), fullPage: true });
    } });
    await scenario(b, 'phone add', { vp, url: 'https://brain.test/hub.html#add', run: async (page, w) => {
      await page.waitForSelector('#jotForm');
      check('quick add: sidebar hidden', await page.locator('nav.side').isHidden());
      await page.fill('#jotForm textarea', 'From the phone'); await page.click('#jotForm button');
      await page.waitForFunction(() => /In the Inbox/.test(document.getElementById('toast').textContent));
      check('quick add: jot POSTs a note to the Inbox', writes(w).pop().body[0].note === 'From the phone');
      await page.click('[data-mode="event"]'); await page.fill('#evForm [name=title]', 'Footy'); await page.fill('#evForm [name=date]', add(4)); await page.click('#evForm button.btn');
      await page.waitForFunction(() => /Added to the Calendar/.test(document.getElementById('toast').textContent));
      const e = writes(w).pop();
      check('quick add: event POSTs a plan row', e.table === 'plan' && e.body[0].title === 'Footy' && e.body[0].date === add(4) && e.body[0].type === '', e.body);
      await page.click('[data-mode="log"]'); await page.waitForSelector('#logForm');
      check('quick add: day log form, no horizontal scroll', await noScroll(page));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-add-390.png'), fullPage: true });
    } });
    await scenario(b, 'phone notes', { vp, url: 'https://brain.test/hub.html#notes', run: async (page) => {
      await page.waitForSelector('.note'); await page.locator('[data-send]').first().click(); await page.waitForSelector('#sendForm');
      check('phone: Notes with the send form open has no horizontal scroll', await noScroll(page));
    } });
  }

  await b.close();
  log.forEach(l => console.log(l));
  console.log('errors:', JSON.stringify(errors));
  process.exit(log.some(l => l.startsWith('FAIL')) || errors.length ? 1 : 0);
})();
