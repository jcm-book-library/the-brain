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
// The page clock is pinned to a quiet mid-week day so week, holiday and payday checks never depend on when the tests run.
const today = new Date(2026, 9, 14, 10, 0, 0), T = iso(today), NOW = today.getTime();
const add = n => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };
const au = s => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4); // typed day first
const shown = s => Number(s.slice(8, 10)) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4); // how a date field shows it
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (email = 'me@example.com') => 'x.' + b64u({ email, sub: 'u1' }) + '.y';
const GOOD = jwt(), FRESH = jwt() + 'f';
const TABLES = ['plan', 'routine', 'log', 'goals', 'people', 'lists', 'notes', 'links', 'settings', 'exercises', 'workout_routines', 'workout_sessions', 'workout_sets', 'buys', 'payments', 'routes', 'activities', 'fitness_history'];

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
  w.insert('people', { id: 'p3', name: 'Ella', birthday: null, last_seen: add(-200), to_see: false, see_every_days: 90, notes: '', groups: 'Family', links: '' });
  w.insert('people', { id: 'p4', name: 'Noah', birthday: '2023-' + add(100).slice(5), last_seen: null, to_see: false, see_every_days: 0, notes: '', groups: 'Family', links: 'p3:Child of' });
  w.insert('plan', { id: 'e7', date: T, end_date: null, time: '18:00', title: 'Dinner with Jo', category: 'Social', type: 'Catch up', done: false, countdown: false, notes: '', people: 'p2' });
  w.insert('buys', { id: 'b1', item: 'Wax Jacket', category: 'Clothing', stage: 'Slotted', project: 'Feb trip', sort_order: 1, rrp: 749, qty: 1, plan_it: true, starred: false, link: 'https://shop.example/jacket' });
  w.insert('buys', { id: 'b2', item: 'Beanie', category: 'Clothing', stage: 'Idea', project: 'Feb trip', sort_order: 2, rrp: null, qty: 1, plan_it: false, starred: false });
  w.insert('buys', { id: 'b3', item: 'Toaster', category: 'Home', stage: 'Researched', rrp: 120, qty: 1, room: 'Kitchen', plan_it: false, starred: false });
  w.insert('buys', { id: 'b4', item: 'Dookie', category: 'Media', stage: 'Slotted', rrp: 65, qty: 1, plan_it: true, starred: false });
  w.insert('buys', { id: 'b5', item: 'Big TV', category: 'Home', stage: 'Slotted', rrp: 2800, qty: 1, plan_it: true, starred: false });
  w.insert('buys', { id: 'b6', item: 'MacBook', category: 'Office & Tech', stage: 'Bought', rrp: 2500, qty: 1, paid: 2500, bought_on: add(-30), plan_it: false, starred: false });
  w.insert('payments', { id: 'm1', name: 'Car rego', amount: 400, date: add(16), from_savings: false, starred: false });
  w.insert('fitness_history', { date: '2024-01-01', steps: 11000, km: 8, active_mins: null, pages: null });
  w.insert('fitness_history', { date: '2024-01-02', steps: 12500, km: 9, active_mins: null, pages: null });
  w.insert('fitness_history', { date: '2025-06-01', steps: 9000, km: 6.5, active_mins: 50, pages: 30 });
  w.insert('workout_routines', { id: 'r1', name: 'Morning', items: 'x1,x2,x3', ladder: '10,8,6' });
  w.insert('workout_sessions', { id: 's1', date: T, routine_id: 'r1', started_at: T + 'T07:00:00Z', finished_at: T + 'T07:40:00Z', feel: 'Strong' });
  w.insert('routes', { id: 'w1', name: 'Creek loop', steps: 6000, km: 4.5, note: '', last_walked: null });
  w.insert('notes', { id: 'n1', date: add(-5), topic: 'Ideas', note: 'Old idea from The Brain', links: null, color: null, pos: null });
  w.insert('notes', { id: 'n2', date: add(-1), topic: '', note: 'Book the car service', links: null, color: null, pos: null });
  w.insert('notes', { id: 'n3', date: add(-30), topic: '', note: 'Kept already', status: 'kept', kept_as: 'Reminder' });
  w.insert('settings', { key: 'payday_anchor', value: add(5), notes: '' });
  w.insert('settings', { key: 'payday_every', value: '14', notes: '' });
  w.activity.push({ date: add(-1), app: 'books', amount: 40, logged_at: add(-1) + 'T10:00:00Z' }, { date: T, app: 'books', amount: 25, logged_at: T + 'T10:00:00Z' });
}

const FILES = { '/hub.html': 'hub.html', '/hub/core.js': 'hub/core.js', '/hub/today.js': 'hub/today.js', '/hub/notes.js': 'hub/notes.js', '/hub/calendar.js': 'hub/calendar.js', '/hub/money.js': 'hub/money.js', '/hub/people.js': 'hub/people.js', '/hub/fitness.js': 'hub/fitness.js' };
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
    if (!m || !w.sb[m[1]]) return json({ message: m ? `Could not find the table 'brain.${m[1]}' in the schema cache` : 'no such path' }, 404);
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
const ses = (at = GOOD, exp = NOW + 3600e3) => ({ 'jcm-sb-session': { at, rt: 'rt1', exp, email: 'me@example.com' } });
async function scenario(browser, name, { init = ses(), vp = { width: 1280, height: 900 }, url = 'https://brain.test/hub.html', setup = seed, run }) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text()); });
  const w = world(); if (setup) setup(w);
  await install(page, w);
  await page.clock.setFixedTime(today);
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

  { const h = fs.readFileSync(path.join(ROOT, 'hub.html'), 'utf8'), v = [...h.matchAll(/src="hub\/\w+\.js\?v=([^"]+)"/g)].map(m => m[1]);
    check('hub.html: every section script carries the same ?v= so browsers fetch new code', v.length === 7 && v.every(x => x === v[0]), v); }
  await scenario(b, 'old session moved', { init: { 'brain-sb-session': { at: GOOD, rt: 'rtOld', exp: NOW + 3600e3, email: 'me@example.com' } }, run: async (page) => {
    await ready(page);
    const st = await page.evaluate(() => [localStorage.getItem('brain-sb-session'), JSON.parse(localStorage.getItem('jcm-sb-session') || 'null')]);
    check('old Brain session moved to the shared key', st[0] === null && st[1] && st[1].rt === 'rtOld', st);
  } });

  await scenario(b, 'today', { run: async (page, w) => {
    await page.waitForSelector('section[aria-label="Today"] .row');
    const todayTxt = await page.locator('section[aria-label="Today"]').innerText();
    check('today: today\'s plan items listed (with people)', todayTxt.includes('Dinner with Jo · Jo'), todayTxt);
    check('today: today\'s plan items listed', todayTxt.includes('Morning walk') && todayTxt.includes('Office') && todayTxt.includes('07:00 (7am)'), todayTxt);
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
    check('nav: counts for Calendar and Notes', /Calendar\s*2 today/.test(await page.locator('#navList').innerText()) && /Notes\s*2/.test(await page.locator('#navList').innerText()), await page.locator('#navList').innerText());
    await page.screenshot({ path: path.join(OUT, 'shot-hub-today.png'), fullPage: true });

    const g0 = gets(w);
    await page.locator('section[aria-label="Today"] input[type=checkbox]').first().check();
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Today"] .row.done').length === 2);
    const pw = writes(w).pop();
    check('tick: one PATCH setting done on that row only', pw.method === 'PATCH' && pw.table === 'plan' && /row_id=eq\.1$/.test(pw.query) && JSON.stringify(pw.body) === '{"done":true}', pw);
    check('tick: no reload after save', gets(w) === g0, [g0, gets(w)]);
    check('tick: no people on it, so nobody\'s last contact changes', !writes(w).some(c => c.table === 'people'));
    await page.locator('section[aria-label="Today"] .row').filter({ hasText: 'Dinner with Jo' }).locator('input[type=checkbox]').check();
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Today"] .row.done').length === 3);
    await page.waitForTimeout(200);
    const cw = writes(w).pop();
    check('tick with people: last contact for Jo set to that day', cw.method === 'PATCH' && cw.table === 'people' && cw.query === '?row_id=eq.' + w.sb.people.find(p => p.id === 'p2').row_id && cw.body.last_seen === T, cw);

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
    check('only plan, notes, log and people were written', writes(w).every(c => ['plan', 'notes', 'log', 'people'].includes(c.table)), writes(w).map(c => c.table));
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
    await page.fill('#sendForm [name=date_au]', au(add(9))); await page.fill('#sendForm [name=time]', '9am'); await page.selectOption('#sendForm [name=kind]', 'Event');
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

  await scenario(b, 'holidays', { url: 'https://brain.test/hub.html#calendar', run: async (page) => {
    await page.waitForSelector('.wk');
    const h = await page.evaluate(() => [holidays(2026), holidays(2027)]);
    check('holidays 2026: Labour Day, Easter, King\'s Birthday, Cup Day, Christmas with Boxing Day moved', h[0]['2026-03-09'] === 'Labour Day' && h[0]['2026-04-03'] === 'Good Friday' && h[0]['2026-04-06'] === 'Easter Monday' && h[0]['2026-06-08'] === 'King’s Birthday' && h[0]['2026-11-03'] === 'Melbourne Cup' && h[0]['2026-12-25'] === 'Christmas Day' && h[0]['2026-12-28'] === 'Boxing Day (obs.)', h[0]);
    check('holidays 2027: Australia Day, Easter, Cup Day, both Christmas days moved', h[1]['2027-01-26'] === 'Australia Day' && h[1]['2027-03-26'] === 'Good Friday' && h[1]['2027-03-29'] === 'Easter Monday' && h[1]['2027-03-08'] === 'Labour Day' && h[1]['2027-11-02'] === 'Melbourne Cup' && h[1]['2027-12-27'] === 'Christmas (obs.)' && h[1]['2027-12-28'] === 'Boxing Day (obs.)', h[1]);
  } });

  await scenario(b, 'calendar', { url: 'https://brain.test/hub.html#calendar', run: async (page, w) => {
    await page.waitForSelector('.wk.open');
    check('weeks: four weeks, the one with today open', await page.locator('.wk').count() === 4 && await page.locator('.wk.open .cell.now').count() === 1);
    const open = await page.locator('.wk.open').innerText();
    check('times: 24-hour with the 12-hour in brackets; typing either is read', await page.evaluate(() => [showTime('19:15'), showTime('07:00'), showTime('00:30'), showTime('12:00'), normTime('7:15pm'), normTime('19:15 (7:15pm)'), normTime('7.30am')].join('|')) === '19:15 (7:15pm)|07:00 (7am)|00:30 (12:30am)|12:00 (12pm)|19:15|19:15|07:30');
    check('day items: time first and in time order, whatever the category', await page.evaluate(() => { hub.rows.plan.push({ row_id: 9001, id: 'z1', date: '2027-01-02', time: '23:30', title: 'BHA v MUN', category: 'Sport', type: '' }, { row_id: 9002, id: 'z2', date: '2027-01-02', time: '19:15', title: 'BBL', category: 'Other', type: '' }, { row_id: 9003, id: 'z3', date: '2027-01-02', time: '', title: 'Tub', category: 'Home', type: '' });
      const l = dayItems('2027-01-02').filter(x => x.row > 9000).map(x => x.label); hub.rows.plan = hub.rows.plan.filter(p => p.row_id < 9000); return l.join('|'); }) === '19:15 (7:15pm) BBL|23:30 (11:30pm) BHA v MUN|Tub');
    check('weeks: open week shows items, birthday and routines', open.includes('Morning walk') && open.includes('15:00 (3pm) Dentist') && open.includes('Sam turns'), open);
    check('weeks: closed weeks show dots', await page.locator('.wk:not(.open) .dots i').count() > 0);
    check('add panel beside the weeks at desktop width', await page.evaluate(() => { const a = document.querySelector('.calmain').getBoundingClientRect(), p = document.querySelector('.calpanel').getBoundingClientRect(); return p.left >= a.right && Math.abs(p.top - a.top) < 4; }));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-weeks.png'), fullPage: true });

    const g0 = gets(w);
    await page.locator(`[data-addon="${add(2)}"]`).click();
    check('tap a day: the panel takes that date', await page.inputValue('#calAdd [name=date]') === add(2));
    const onDay = () => page.locator('#calAdd [data-clash]').innerText();
    check('on that day: a list naming what else is on', /On that day[\s\S]*15:00 \(3pm\) Dentist/i.test(await onDay()) && await page.locator('#calAdd .onlist li').count() >= 1, await onDay());
    check('dates: the field shows 16 Oct 2026, never the browser\'s own order', await page.inputValue('#calAdd [name=date_au]') === shown(add(2)) && await page.locator('#calAdd input[type=date]').count() === 2 && await page.evaluate(() => [...document.querySelectorAll('#calAdd input[type=date]')].every(i => i.getAttribute('aria-hidden') === 'true')));
    await page.fill('#calAdd [name=date_au]', au(add(20)));
    check('dates: typing DD/MM/YYYY sets the date and refreshes what\'s on', await page.inputValue('#calAdd [name=date]') === add(20) && /Concert/.test(await onDay()), [await page.inputValue('#calAdd [name=date]'), await onDay()]);
    await page.fill('#calAdd [name=date_au]', '31/02/2027');
    check('dates: an impossible date is refused, not guessed', await page.evaluate(() => !document.querySelector('#calAdd [name=date_au]').checkValidity()) && await page.inputValue('#calAdd [name=date]') === '');
    await page.fill('#calAdd [name=date_au]', add(2).slice(8) + '-' + add(2).slice(5, 7) + '-' + add(2).slice(2, 4));
    await page.locator('#calAdd [name=title]').focus();
    check('dates: D-M-YY is read too and tidied to 16 Oct 2026', await page.inputValue('#calAdd [name=date]') === add(2) && await page.inputValue('#calAdd [name=date_au]') === shown(add(2)), await page.inputValue('#calAdd [name=date_au]'));
    check('dates: parsing is day first', await page.evaluate(() => [parseAu('3/4/2027'), parseAu('03/04/27'), parseAu('13/13/2027'), parseAu('2027-01-05'), parseAu(''), parseAu('3 Jan 27'), parseAu('3 JAN 2027'), parseAu('21st September 2027'), parseAu('3-jan-27'), parseAu('30 Feb 2027'), parseAu('3 Foo 2027'), auDate('2027-09-03')].join('|')) === '2027-04-03|2027-04-03||2027-01-05||2027-01-03|2027-01-03|2027-09-21|2027-01-03|||3 Sep 2027');
    await page.fill('#calAdd [name=title]', 'Lunch'); await page.fill('#calAdd [name=time]', '12:30pm'); await page.selectOption('#calAdd [name=kind]', 'Catch-up');
    await page.fill('#calAdd [name=who]', 'Sam'); await page.press('#calAdd [name=who]', 'Enter');
    check('people: Sam attached as a chip', (await page.locator('#calAdd .pchips').innerText()).includes('Sam'));
    await page.click('#calAdd button.btn');
    await page.waitForFunction(() => /12:30 \(12:30pm\) Lunch · Sam/.test(document.querySelector('.wk.open').textContent));
    let c = writes(w).pop();
    check('add: POST with kind fields and people ids', c.method === 'POST' && c.body[0].title === 'Lunch' && c.body[0].time === '12:30' && c.body[0].type === 'Catch up' && c.body[0].category === 'Social' && c.body[0].people === 'p1' && c.body[0].date === add(2), c.body);

    await page.locator('[data-calitem]').filter({ hasText: 'Dentist' }).click();
    await page.waitForSelector('#calEdit');
    check('edit: panel holds the item', await page.inputValue('#calEdit [name=title]') === 'Dentist');
    await page.fill('#calEdit [name=title]', 'Dentist (moved)'); await page.click('#calEdit button.btn');
    await page.waitForFunction(() => /Dentist \(moved\)/.test(document.querySelector('.wk.open').textContent));
    c = writes(w).pop();
    check('edit: PATCH that row, kind unchanged so type and category untouched', c.method === 'PATCH' && /row_id=eq\.3$/.test(c.query) && c.body.title === 'Dentist (moved)' && !('type' in c.body) && !('category' in c.body), c);
    await page.locator('[data-calitem]').filter({ hasText: 'Morning walk' }).click();
    await page.selectOption('#calEdit [name=kind]', 'Event'); await page.click('#calEdit button.btn');
    await page.waitForFunction(() => /★ Morning walk/.test(document.querySelector('.wk.open').textContent));
    c = writes(w).pop();
    check('edit: kind Event keeps the type and adds ★', c.body.type === 'Routine ★' && c.body.category === 'Fitness', c.body);
    page.once('dialog', d => d.accept());
    await page.locator('[data-calitem]').filter({ hasText: 'Lunch' }).click(); await page.click('[data-caldel]');
    await page.waitForFunction(() => !/Lunch/.test(document.querySelector('.wk.open').textContent));
    check('delete removes one row', writes(w).pop().method === 'DELETE' && !w.sb.plan.some(p => p.title === 'Lunch'));
    check('calendar: no reload after saves', gets(w) === g0, [g0, gets(w)]);

    const busy = await page.evaluate(() => [...document.querySelectorAll('.wk:not(.open) button.dots')].find(b => b.querySelector('i')).dataset.calday);
    await page.click(`.wk:not(.open) button.dots[data-calday="${busy}"]`); await page.waitForSelector('.dayp');
    const dp = await page.locator('.dayp').innerText();
    check('day panel: a dotted day opens underneath its week with everything in full', await page.locator('.dayp').count() === 1 && /19:00 \(7pm\) ★ Concert|Overseas trip|Pay day|birthday|turns/i.test(dp) && await page.locator(`.cell.sel[data-calday="${busy}"]`).count() === 1, dp);
    check('day panel: spans the week under its days', await page.evaluate(d => { const p = document.querySelector('.dayp').getBoundingClientRect(), wk = document.querySelector('.dayp').parentElement, cells = [...wk.querySelectorAll('.cell')].map(c => c.getBoundingClientRect()); return Math.abs(p.left - cells[0].left) < 2 && Math.abs(p.right - cells[6].right) < 2 && p.top > cells[0].bottom - 1; }, busy));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-daypanel.png'), fullPage: true });
    await page.click('.dayp [data-addon]');
    check('day panel: Add on this day fills the form with that date', await page.inputValue('#calAdd [name=date]') === busy && await page.inputValue('#calAdd [name=date_au]') === shown(busy));
    await page.click('.dayp .linkbtn[data-calday]');
    check('day panel: Close hides it', await page.locator('.dayp').count() === 0);
    await page.click(`.wk.open .cell[data-calday="${add(2)}"]`, { position: { x: 60, y: 150 } }); await page.waitForSelector('.dayp');
    check('day panel: a day in the open week opens too', /Dentist \(moved\)/.test(await page.locator('.dayp').innerText()));
    await page.locator('.dayp [data-calitem]').filter({ hasText: 'Dentist' }).click(); await page.waitForSelector('#calEdit');
    check('day panel: tapping an item edits it', await page.inputValue('#calEdit [name=title]') === 'Dentist (moved)');
    await page.click('#calEdit [data-act="evCancel"]');

    await page.click('[data-calmove="28"]');
    check('later: moves four weeks, back-to-this-week shows', /From/.test(await page.locator('.calmain .head').innerText()) && await page.locator('[data-calmove="0"]').count() === 1);
    await page.click('[data-calmove="0"]'); await page.waitForSelector('.wk.open .cell.now');

    await page.click('[data-calview="months"]'); await page.waitForSelector('.months');
    const m = await page.locator('.months').innerText();
    check('months: five lanes with the trip, concert, birthday', /Away[\s\S]*Events[\s\S]*Birthdays[\s\S]*Pay days[\s\S]*Holidays/.test(m) && m.includes('Overseas trip') && m.includes('Concert') && m.includes('Sam turns'), m);
    check('months: trip drawn as a bar', await page.locator('.lane .mark.bar').count() === 1);
    await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-months.png'), fullPage: true });
    await page.locator('.mbands button').nth(3).click(); await page.waitForSelector('.wk.open');
    check('months: a band opens that week in Weeks', /From/.test(await page.locator('.calmain .head').innerText()));

    await page.click('[data-calview="year"]'); await page.waitForSelector('.year svg');
    const y = today.getFullYear(), n = Math.round((Date.UTC(y + 2, 0, 1) - Date.UTC(y, 0, 1)) / 864e5);
    check('year: a dot for every day of this year and next', await page.locator('.year svg circle').count() === n + 1, await page.locator('.year svg circle').count());
    check('year: ★ events labelled', (await page.locator('.year svg').innerHTML()).includes('Concert'));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-year.png'), fullPage: true });
    await page.locator('.jumps .chip').nth(2).click(); await page.waitForSelector('.wk.open');
    check('year: a month opens in Weeks', true);
  } });

  await scenario(b, 'calendar search jump', { url: 'https://brain.test/hub.html', run: async (page) => {
    await ready(page);
    await page.fill('#q', 'concert'); await page.waitForSelector('a.row.link'); await page.click('a.row.link');
    await page.waitForSelector('.wk.open');
    check('search result opens its week in Weeks', (await page.locator('.wk.open').innerText()).includes('Concert'));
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

  await scenario(b, 'refresh', { init: ses(GOOD, NOW - 1000), run: async (page, w) => {
    await ready(page);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('jcm-sb-session')));
    check('expired token: refreshed once, new session kept', w.refreshes === 1 && s.at === FRESH && s.rt === 'rt2', [w.refreshes, s]);
  } });

  await scenario(b, 'sign out', { run: async (page, w) => {
    await ready(page);
    await page.click('[data-act="signout"]'); await page.waitForSelector('#signin:not([hidden])');
    check('sign out: session gone, logout sent', !(await page.evaluate(() => localStorage.getItem('jcm-sb-session'))) && w.logouts === 1);
  } });

  await scenario(b, 'money plan maths', { url: 'https://brain.test/hub.html#money', run: async (page) => {
    await page.waitForSelector('.cards');
    const r = await page.evaluate(() => {
      const pays = ['2027-01-01', '2027-01-15', '2027-01-29', '2027-02-12', '2027-02-26', '2027-03-12'];
      const B = (row_id, o) => ({ row_id, plan_it: true, stage: 'Slotted', qty: 1, starred: false, category: 'Home', ...o });
      const buys = [B(1, { item: 'A', rrp: 300, needed_date: '2027-01-20' }), B(2, { item: 'B', rrp: 749 }), B(3, { item: 'C', rrp: 65, category: 'Media' }), B(4, { item: 'D', rrp: 2800 }),
        B(5, { item: 'E', rrp: 200, starred: true, star_date: '2027-02-13' }), B(6, { item: 'F', rrp: null }), B(7, { item: 'G', rrp: 50, plan_it: false }), B(8, { item: 'H', rrp: 40, stage: 'Bought' })];
      const pm = [{ row_id: 1, name: 'Rego', amount: 400, date: '2027-01-16', from_savings: false }, { row_id: 2, name: 'Holiday', amount: 1000, date: '2027-01-02', from_savings: true }, { row_id: 3, name: 'Old', amount: 50, date: '2026-12-01' }];
      const p = planBuys(buys, pm, pays, { budget: 450, media: 100, pi4Max: 2000 });
      return { cols: p.cols.map(c => ({ lines: c.lines.map(l => l.what + (l.part ? ' ' + l.part : '') + ':' + l.amt), media: c.mediaLines.map(l => l.what), room: c.room })), tray: p.tray.map(x => x.b.item + ': ' + x.why) };
    });
    check('plan: needed-by item goes in the first pay with room before its date', r.cols[0].lines.includes('A:300'), r.cols[0]);
    check('plan: payment from savings shown but takes no room', r.cols[0].lines.includes('Holiday:1000') && r.cols[0].room === 150, r.cols[0]);
    check('plan: known payment uses its pay\'s room', r.cols[1].lines.includes('Rego:400') && r.cols[1].room === 50, r.cols[1]);
    check('plan: ★ with a date sits in that pay', r.cols[3].lines.includes('E:200'), r.cols[3]);
    check('plan: over the pay budget goes Pay in 4 over four pays with room', r.cols[2].lines.includes('B 1/4:187.25') && r.cols[5].lines.includes('B 4/4:187.25') && !r.cols[1].lines.some(l => l.startsWith('B')), r.cols);
    check('plan: Media fits the media slice', r.cols[0].media.includes('C'), r.cols[0]);
    check('plan: over $2,000 is a saving goal, no price waits, unmarked and bought left out', r.tray.some(t => /^D: Saving goal/.test(t)) && r.tray.some(t => t === 'F: No price yet') && !JSON.stringify(r).includes('"G') && !JSON.stringify(r).includes('H:'), r.tray);
    check('plan: payments before the first pay ignored', !JSON.stringify(r.cols).includes('Old'));
  } });

  await scenario(b, 'money', { url: 'https://brain.test/hub.html#money', run: async (page, w) => {
    await page.waitForSelector('.cards');
    check('money: eight category cards in equal rows', await page.evaluate(() => { const c = [...document.querySelectorAll('.card')].map(x => x.getBoundingClientRect()); return c.length === 8 && c.every(x => Math.abs(x.width - c[0].width) < 2) && Math.abs(c[0].top - c[3].top) < 2; }));
    const clothing = await page.locator('.card').filter({ hasText: 'Clothing' }).innerText();
    check('money: card counts products, ideas, projects and next', /1 product · 1 idea/.test(clothing) && /Projects: Feb trip/.test(clothing) && /Next: Wax Jacket/.test(clothing), clothing);
    await page.screenshot({ path: path.join(OUT, 'shot-hub-money.png'), fullPage: true });
    const g0 = gets(w);
    await page.click('.card[data-mcat="Clothing"]'); await page.waitForSelector('section[aria-label="Feb trip"]');
    const proj = await page.locator('section[aria-label="Feb trip"]').innerText();
    check('category: project box with items in order and a rough total', /Wax Jacket[\s\S]*Beanie/.test(proj) && /about \$749/.test(proj), proj);
    await page.click('[data-mopen="' + w.sb.buys.find(x => x.id === 'b2').row_id + '"]');
    await page.click('[data-mact="planit"]'); await page.waitForTimeout(200);
    let c = writes(w).pop();
    check('plan it: PATCH plan_it and stage Slotted', c.method === 'PATCH' && c.table === 'buys' && c.body.plan_it === true && c.body.stage === 'Slotted', c.body);
    await page.click('[data-mact="star"]'); await page.fill('#starForm [name=d_au]', au(add(12))); await page.click('#starForm button.btn');
    await page.waitForFunction(() => /On the calendar/.test(document.getElementById('toast').textContent));
    const ws = writes(w), sp = ws[ws.length - 2], sb2 = ws[ws.length - 1];
    check('★ put on calendar: plan item with ★, then the buy points at it', sp.table === 'plan' && sp.method === 'POST' && /★$/.test(sp.body[0].type) && sp.body[0].date === add(12) && sb2.table === 'buys' && sb2.body.starred === true && sb2.body.plan_id === sp.body[0].id && sb2.body.star_date === add(12), [sp.body, sb2.body]);
    await page.click('[data-mact="unstar"]'); await page.waitForTimeout(250);
    const us = writes(w).slice(-2);
    check('remove ★: calendar item deleted and buy unstarred', us[0].method === 'DELETE' && us[0].table === 'plan' && us[1].body.starred === false && !w.sb.plan.some(p => p.id === sp.body[0].id), us);
    await page.click('[data-mact="bought"]'); await page.waitForFunction(() => /Bought:/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('bought: PATCH stage Bought dated today', c.body.stage === 'Bought' && c.body.bought_on === T && c.body.plan_it === false, c.body);
    check('money: no reload after saves', gets(w) === g0, [g0, gets(w)]);
    await page.click('[data-mcat=""]'); await page.fill('#mq', 'toast'); await page.waitForSelector('section[aria-label="Found"]');
    check('search: finds the toaster', (await page.locator('section[aria-label="Found"]').innerText()).includes('Toaster'));
    await page.fill('#mq', ''); await page.waitForSelector('.cards');
    await page.click('[data-mact="add"]'); await page.fill('#buyAdd [name=what]', 'Lint roller'); await page.click('#buyAdd button.btn');
    await page.waitForFunction(() => /buy list/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('new buy: POST as an idea when no price', c.table === 'buys' && c.body[0].item === 'Lint roller' && c.body[0].stage === 'Idea', c.body);
    await page.click('[data-mtab="plan"]'); await page.waitForSelector('.paycols');
    const plan = await page.locator('main').innerText();
    check('plan tab: eight pays, items placed, saving goal in the tray', await page.locator('.paycol').count() === 8 && plan.includes('Wax Jacket') && plan.includes('Car rego') && /Big TV[\s\S]*Saving goal/.test(plan), plan.slice(0, 600));
    check('plan tab: pays in equal-width columns', await page.evaluate(() => { const c = [...document.querySelectorAll('.paycol')].map(x => x.getBoundingClientRect().width); return Math.max(...c) - Math.min(...c) < 2; }));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-money-plan.png'), fullPage: true });
    await page.click('[data-mact="payadd"]'); await page.fill('#payForm [name=name]', 'Insurance'); await page.fill('#payForm [name=amount]', '$1,200'); await page.check('#payForm [name=savings]'); await page.click('#payForm button.btn');
    await page.waitForFunction(() => /Insurance/.test(document.querySelector('section[aria-label="Known payments"]').textContent));
    c = writes(w).pop();
    check('known payment: POST with amount and from savings', c.table === 'payments' && c.body[0].amount === 1200 && c.body[0].from_savings === true, c.body);
    check('money: only buys, plan and payments written', writes(w).every(x => ['buys', 'plan', 'payments'].includes(x.table)), writes(w).map(x => x.table));
  } });

  await scenario(b, 'push to tomorrow', { setup: w => { seed(w);
      w.insert('plan', { id: 'e8', date: T, end_date: null, time: '', title: 'Buy: Toaster', category: 'Home', type: 'Buy ★', done: false, countdown: false, notes: '$120' });
      Object.assign(w.sb.buys.find(x => x.id === 'b3'), { starred: true, star_date: T, plan_id: 'e8' }); }, run: async (page, w) => {
    await page.waitForSelector('section[aria-label="Today"] .row');
    const sec = () => page.locator('section[aria-label="Today"]');
    check('tomorrow: a button on open single-day items only, none on done ones', await sec().locator('.row').filter({ hasText: 'Dinner with Jo' }).locator('[data-push]').count() === 1 && await sec().locator('.row').filter({ hasText: 'Office' }).locator('[data-push]').count() === 0);
    check('tomorrow: rows still line up (same right edge for tags)', await page.evaluate(() => { const t = [...document.querySelectorAll('section[aria-label="Today"] .row .tag')].map(x => Math.round(x.getBoundingClientRect().right)); return t.length > 2 && t.every(x => x === t[0]); }));
    const g0 = gets(w);
    await sec().locator('.row').filter({ hasText: 'Dinner with Jo' }).locator('[data-push]').click();
    await page.waitForFunction(() => /Moved to tomorrow/.test(document.getElementById('toast').textContent));
    let c = writes(w).pop();
    check('tomorrow: one PATCH moving the date a day on', c.method === 'PATCH' && c.table === 'plan' && JSON.stringify(c.body) === JSON.stringify({ date: add(1) }) && c.query === '?row_id=eq.' + w.sb.plan.find(x => x.id === 'e7').row_id, c);
    check('tomorrow: gone from Today, shown under tomorrow, no reload', !(await sec().innerText()).includes('Dinner with Jo') && (await page.locator('.six .day').first().innerText()).includes('Dinner with Jo') && gets(w) === g0);
    await sec().locator('.row').filter({ hasText: 'Buy: Toaster' }).locator('[data-push]').click();
    await page.waitForFunction(() => /Moved to tomorrow: Buy/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('tomorrow: a ★ from Money moves its buy\'s date too', c.table === 'buys' && c.body.star_date === add(1) && w.sb.buys.find(x => x.id === 'b3').star_date === add(1), c);
    await page.screenshot({ path: path.join(OUT, 'shot-hub-today-push.png'), fullPage: true });
  } });

  await scenario(b, 'money staples', { url: 'https://brain.test/hub.html#money', setup: w => { seed(w);
      w.insert('buys', { id: 'b7', item: 'Dish soap', category: 'Home', stage: 'Bought', rrp: 6, qty: 1, paid: 6, bought_on: add(-10), plan_it: false, starred: false, staple: true }); }, run: async (page, w) => {
    await page.waitForSelector('.cards');
    await page.click('.card[data-mcat="Home"]'); await page.waitForSelector('section[aria-label="Products"]');
    check('staples: a bought staple stays out of its category', !(await page.locator('main').innerText()).includes('Dish soap'));
    await page.click('[data-mtab="staples"]'); await page.waitForSelector('section[aria-label="Staples"]');
    check('staples: its own tab, two equal halves', /Dish soap/.test(await page.locator('section[aria-label="Staples"]').innerText()) && await page.evaluate(() => { const a = document.querySelector('section[aria-label="Staples"]').getBoundingClientRect(), b = document.querySelector('section[aria-label="On the buy list"]').getBoundingClientRect(); return Math.abs(a.width - b.width) < 2 && Math.abs(a.top - b.top) < 2; }));
    const soap = w.sb.buys.find(x => x.id === 'b7').row_id;
    await page.click(`[data-mopen="${soap}"]`); await page.click('[data-mact="again"]');
    await page.waitForFunction(() => /Back on the buy list/.test(document.getElementById('toast').textContent));
    let c = writes(w).pop();
    check('need another: the same row goes back on the buy list, last bought kept', c.method === 'PATCH' && c.body.stage === 'Researched' && !('bought_on' in c.body) && !('staple' in c.body), c.body);
    check('need another: shown under On the buy list', /Dish soap/.test(await page.locator('section[aria-label="On the buy list"]').innerText()) && !/Dish soap/.test(await page.locator('section[aria-label="Staples"]').innerText()));
    check('need another: card shows Last bought', /Last bought/.test(await page.locator('.brow.open').innerText()));
    await page.click('[data-mact="bought"]'); await page.waitForFunction(() => /Bought: Dish soap/.test(document.getElementById('toast').textContent));
    check('bought again: back in Staples', /Dish soap/.test(await page.locator('section[aria-label="Staples"]').innerText()));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-money-staples.png'), fullPage: true });
    await page.click('[data-mtab="items"]'); await page.click('[data-mcat=""]'); await page.click('.card[data-mcat="Office & Tech"]'); await page.waitForSelector('section[aria-label="Bought"]');
    await page.click('[data-mopen="' + w.sb.buys.find(x => x.id === 'b6').row_id + '"]'); await page.click('[data-mact="staple"]');
    await page.waitForFunction(() => /In Staples: MacBook/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('keep as staple: PATCH staple on a bought item; it leaves the Bought list', JSON.stringify(c.body) === '{"staple":true}' && !(await page.locator('main').innerText()).includes('MacBook'), c.body);
  } });

  await scenario(b, 'staples column missing', { url: 'https://brain.test/hub.html#money', run: async (page, w) => {
    await page.route(SBU + '/rest/v1/buys?*', r => r.request().method() === 'PATCH' ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST204', message: "Could not find the 'staple' column of 'buys' in the schema cache" }) }) : r.fallback());
    await page.waitForSelector('.cards'); await page.click('.card[data-mcat="Office & Tech"]'); await page.waitForSelector('section[aria-label="Bought"]');
    await page.click('[data-mopen="' + w.sb.buys.find(x => x.id === 'b6').row_id + '"]'); await page.click('[data-mact="staple"]');
    await page.waitForFunction(() => /09-life-hub-staples/.test(document.getElementById('toast').textContent));
    check('staples before 09 is run: says which SQL file to run', true);
  } });

  await scenario(b, 'people', { url: 'https://brain.test/hub.html#people', run: async (page, w) => {
    await page.waitForSelector('section[aria-label="Due for contact"]');
    const bd = await page.locator('section[aria-label="Birthdays next 30 days"]').innerText(), due = await page.locator('section[aria-label="Due for contact"]').innerText();
    check('due: Sam\'s birthday in the next 30 days, with the age', /Sam turns \d+/.test(bd), bd);
    check('due: Ella due for contact under Family; not-set and ad hoc people never due', /Family[\s\S]*Ella[\s\S]*months ago/i.test(due) && !due.includes('Noah') && !due.includes('Jo'), due);
    check('due: pairs side by side at equal width', await page.evaluate(() => { const s = [...document.querySelectorAll('.pair > .sec')].map(x => x.getBoundingClientRect()); return s.length === 2 && Math.abs(s[0].width - s[1].width) < 2; }));
    check('nav: Family & Friends shows the due count', /Family & Friends\s*1 due/.test(await page.locator('#navList').innerText()), await page.locator('#navList').innerText());
    check('catch-ups planned: from calendar items with people', (await page.locator('section[aria-label="Catch-ups planned"]').innerText()).includes('Dinner with Jo'));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-people.png'), fullPage: true });
    const ella = w.sb.people.find(p => p.id === 'p3');
    await page.click('[data-plan="' + ella.row_id + '"]'); await page.waitForSelector('#catchForm');
    check('plan a catch-up: form with Ella attached, kind Catch-up', await page.inputValue('#catchForm [name=people]') === 'p3' && await page.inputValue('#catchForm [name=kind]') === 'Catch-up');
    await page.fill('#catchForm [name=date_au]', au(add(6))); await page.click('#catchForm button.btn');
    await page.waitForFunction(() => /Nobody is due/.test(document.querySelector('section[aria-label="Due for contact"]').textContent));
    let c = writes(w).pop();
    check('plan a catch-up: POST plan with Ella, and she leaves Due', c.table === 'plan' && c.body[0].people === 'p3' && c.body[0].type === 'Catch up' && c.body[0].date === add(6), c.body);
    await page.click('[data-ptab="people"]'); await page.waitForSelector('.prow');
    await page.click('[data-group="Missing"]');
    const miss = await page.locator('section[aria-label="People"]').innerText();
    check('missing: lists what each person lacks', /Jo[\s\S]*no birthday, rhythm, group/.test(miss) && /Ella[\s\S]*no birthday/.test(miss), miss);
    await page.click('[data-group="All"]');
    check('people: parent row lists the child', /Ella\s*\+ Noah/.test(await page.locator('section[aria-label="People"]').innerText()));
    const jo = w.sb.people.find(p => p.id === 'p2');
    await page.click('[data-popen="' + jo.row_id + '"]'); await page.click('[data-touch="' + jo.row_id + '"]');
    await page.waitForFunction(() => /In touch with Jo/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('in touch today: PATCH last_seen today', c.table === 'people' && c.body.last_seen === T, c.body);
    await page.click('[data-pact="edit"]'); await page.waitForSelector('#personForm');
    await page.fill('#personForm [name=bd]', '14'); await page.selectOption('#personForm [name=bm]', '3'); await page.selectOption('#personForm [name=every]', '90'); await page.fill('#personForm [name=groups]', 'Uni, Cricket');
    await page.selectOption('#personForm [name=rel]', 'Partner'); await page.fill('#personForm [name=lwho]', 'Sam'); await page.click('#personForm [data-act="addlink"]');
    check('link chip added, typed fields kept', (await page.locator('#personForm .ppl').innerText()).includes('partner: Sam') && await page.inputValue('#personForm [name=bd]') === '14');
    await page.click('#personForm button.btn'); await page.waitForFunction(() => /Saved/.test(document.getElementById('toast').textContent));
    c = writes(w).pop();
    check('edit person: birthday without a year, rhythm, groups and link saved', c.method === 'PATCH' && c.body.birthday === '1904-03-14' && c.body.see_every_days === 90 && c.body.groups === 'Uni, Cricket' && c.body.links === 'p1:Partner', c.body);
    await page.click('[data-ptab="year"]'); await page.waitForSelector('.bmonths');
    const yr = await page.locator('.bmonths').innerText();
    check('birthdays: twelve months, children with their parent', await page.locator('.bmonths > .sec').count() === 12 && /Noah · turns \d+ · Ella’s/.test(yr) && /Jo/.test(yr), yr);
  } });

  await scenario(b, 'fitness', { url: 'https://brain.test/hub.html#fitness', run: async (page, w) => {
    await page.waitForSelector('.dstrip');
    check('this month: seven days to log, yesterday marked logged', await page.locator('.dbtn').count() === 7 && (await page.locator('.dbtn').nth(5).innerText()).includes('✓ logged'));
    check('this month: four measures against goals', (await page.locator('section[aria-label="Month so far"] .stat').count()) === 4);
    check('this month: chart has a bar slot per day and a goal line', await page.evaluate(() => document.querySelectorAll('section[aria-label="By day"] svg path').length >= 1 && /Goal 10,000/.test(document.querySelector('section[aria-label="By day"] svg').textContent)));
    check('workouts this month: session with its length', /Morning[\s\S]*40m/.test(await page.locator('section[aria-label="Workouts this month"]').innerText()));
    check('mood: yesterday\'s square coloured Good', await page.evaluate(d => { const c = [...document.querySelectorAll('.mcell')].find(x => x.textContent === String(Number(d.slice(8)))); return !!c && /212, 238, 214/.test(getComputedStyle(c).backgroundColor); }, add(-1)) || add(-1).slice(0, 7) !== T.slice(0, 7));
    await page.screenshot({ path: path.join(OUT, 'shot-hub-fitness.png'), fullPage: true });
    await page.click(`[data-fday="${add(-1)}"]`); await page.waitForSelector(`#logForm[data-date="${add(-1)}"]`);
    check('log a day: picking yesterday loads its numbers', await page.inputValue('#logForm [name=steps]') === '12000');
    await page.fill('#logForm [name=steps]', '12500'); await page.click('#logForm button.btn');
    await page.waitForFunction(() => /Saved/.test(document.getElementById('toast').textContent));
    let c = writes(w).pop();
    check('log a day: PATCHes that day\'s row', c.method === 'PATCH' && c.table === 'log' && c.body.steps === 12500 && !('pages' in c.body), c);
    await page.click('[data-fmetric="km"]');
    check('chart: switches measure', /Goal 7/.test(await page.locator('section[aria-label="By day"] svg').textContent()));
    await page.click('[data-ftab="history"]'); await page.waitForSelector('.years');
    const ys = await page.locator('.ybtn b').allInnerTexts();
    check('history: years from where the data starts to this year', ys[0] === '2024' && ys[ys.length - 1] === String(today.getFullYear()), ys);
    await page.click('[data-fyear="2024"]');
    check('history: picked year by month with Jan from the history table', /11,750/.test(await page.locator('table.tbl').innerText()), await page.locator('table.tbl').innerText());
    const best = await page.locator('section[aria-label="Bests and streaks"]').innerText();
    check('bests: most steps in a day comes from either source', /12,500/.test(best) && /Longest run/.test(best), best);
    await page.screenshot({ path: path.join(OUT, 'shot-hub-fitness-history.png'), fullPage: true });
    await page.click('[data-ftab="acts"]'); await page.waitForSelector('section[aria-label="Walking routes"]');
    check('activities: routines listed', (await page.locator('section[aria-label="Workouts"]').innerText()).includes('Morning'));
    await page.click('[data-froute]'); await page.click('[data-fact="walked"]');
    await page.waitForFunction(() => /Added 6,000 steps/.test(document.getElementById('toast').textContent));
    const wl = writes(w).slice(-2);
    check('walked it today: today\'s steps and km added, route dated', wl[0].table === 'log' && wl[0].body[0].steps === 6000 && wl[0].body[0].km === 4.5 && wl[1].table === 'routes' && wl[1].body.last_walked === T, wl.map(x => x.body));
    await page.click('[data-fact="actadd"]'); await page.fill('#actForm [name=activity]', 'Swim'); await page.fill('#actForm [name=minutes]', '30'); await page.click('#actForm button.btn');
    await page.waitForFunction(() => /Swim/.test(document.querySelector('section[aria-label="Other activities"]').textContent));
    c = writes(w).pop();
    check('log an activity: POST done with minutes', c.table === 'activities' && c.body[0].status === 'done' && c.body[0].minutes === 30 && c.body[0].date === T, c.body);
    await page.fill('#tryForm [name=t]', 'Bouldering'); await page.click('#tryForm button');
    await page.waitForFunction(() => /Bouldering/.test(document.querySelector('section[aria-label="To try"]').textContent));
    check('to try: POST status try', writes(w).pop().body[0].status === 'try');
    check('fitness: history never written', !writes(w).some(x => x.table === 'fitness_history'));
  } });

  await scenario(b, 'notes send to sections', { url: 'https://brain.test/hub.html#notes', run: async (page, w) => {
    await page.waitForSelector('.note');
    await page.locator('.note').filter({ hasText: 'Book the car service' }).locator('[data-tomoney]').click();
    await page.waitForFunction(() => /Money/.test((document.querySelector('section[aria-label="Just moved"]') || {}).textContent || ''));
    let ws = writes(w).slice(-2);
    check('send to Money: an idea on the buy list, note sent there', ws[0].table === 'buys' && ws[0].body[0].stage === 'Idea' && ws[1].body.sent_to === 'money:' + ws[0].body[0].id, ws.map(x => x.body));
    await page.click('[data-undo="0"]'); await page.waitForFunction(() => /Book the car service/.test(document.querySelector('section[aria-label="Inbox"]').textContent));
    ws = writes(w).slice(-2);
    check('undo: the buy is removed again', ws[0].method === 'DELETE' && ws[0].table === 'buys' && ws[1].body.status === null, ws);
    await page.locator('.note').filter({ hasText: 'Book the car service' }).locator('[data-toperson]').click();
    await page.fill('#toPersonForm [name=who]', 'Jo'); await page.click('#toPersonForm button');
    await page.waitForFunction(() => /Jo/.test((document.querySelector('section[aria-label="Just moved"]') || {}).textContent || ''));
    ws = writes(w).slice(-2);
    check('send to Family & Friends: added to Jo\'s notes', ws[0].table === 'people' && /Loves hiking\n.*: Book the car service/.test(ws[0].body.notes) && ws[1].body.sent_to === 'people:p2', ws.map(x => x.body));
    await page.locator('.note').filter({ hasText: 'Old idea' }).locator('[data-tofit]').click();
    await page.waitForFunction(() => /To try/.test(document.querySelector('section[aria-label="Just moved"]').textContent));
    ws = writes(w).slice(-2);
    check('send to Fitness: on the To try list', ws[0].table === 'activities' && ws[0].body[0].status === 'try' && ws[1].body.sent_to.startsWith('fitness:'), ws.map(x => x.body));
  } });

  await scenario(b, 'tables missing', { url: 'https://brain.test/hub.html#money', setup: w => { seed(w); delete w.sb.buys; }, run: async (page) => {
    await page.waitForSelector('main .err');
    check('tables missing: says to run the drop 2 SQL file', /07-life-hub-drop2\.sql/.test(await page.locator('main').innerText()));
  } });

  for (const vp of [{ width: 390, height: 844 }]) {
    for (const sec of ['money', 'people', 'fitness']) await scenario(b, 'phone ' + sec, { vp, url: 'https://brain.test/hub.html#' + sec, run: async (page) => {
      await page.waitForSelector('main h1'); await page.waitForTimeout(150);
      check('phone: ' + sec + ' has no horizontal scroll', await noScroll(page));
      if (sec === 'fitness') for (const t of ['history', 'acts']) { await page.click(`[data-ftab="${t}"]`); await page.waitForTimeout(100); check('phone: fitness ' + t + ' has no horizontal scroll', await noScroll(page)); }
      if (sec === 'money') { await page.click('[data-mtab="plan"]'); await page.waitForTimeout(100); check('phone: money plan has no horizontal scroll', await noScroll(page)); }
      if (sec === 'people') { await page.click('[data-ptab="people"]'); await page.waitForTimeout(100); check('phone: people list has no horizontal scroll', await noScroll(page)); }
      await page.screenshot({ path: path.join(OUT, `shot-hub-${sec}-390.png`), fullPage: true });
    } });
    await scenario(b, 'phone today', { vp, run: async (page) => {
      await page.waitForSelector('section[aria-label="Today"] .row');
      check('phone: Today has no horizontal scroll', await noScroll(page));
      check('phone: Tomorrow button fits on the row', await page.locator('section[aria-label="Today"] [data-push]').count() >= 1 && await page.evaluate(() => [...document.querySelectorAll('section[aria-label="Today"] [data-push]')].every(b => b.getBoundingClientRect().right <= window.innerWidth)));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-today-390.png'), fullPage: true });
    } });
    await scenario(b, 'phone add', { vp, url: 'https://brain.test/hub.html#add', run: async (page, w) => {
      await page.waitForSelector('#jotForm');
      check('quick add: sidebar hidden', await page.locator('nav.side').isHidden());
      await page.fill('#jotForm textarea', 'From the phone'); await page.click('#jotForm button');
      await page.waitForFunction(() => /In the Inbox/.test(document.getElementById('toast').textContent));
      check('quick add: jot POSTs a note to the Inbox', writes(w).pop().body[0].note === 'From the phone');
      await page.click('[data-mode="event"]'); await page.fill('#evForm [name=title]', 'Footy'); await page.fill('#evForm [name=date_au]', au(add(4))); await page.click('#evForm button.btn');
      await page.waitForFunction(() => /Added to the Calendar/.test(document.getElementById('toast').textContent));
      const e = writes(w).pop();
      check('quick add: event POSTs a plan row', e.table === 'plan' && e.body[0].title === 'Footy' && e.body[0].date === add(4) && e.body[0].type === '', e.body);
      await page.click('[data-mode="buy"]'); await page.fill('#buyForm [name=what]', 'Doormat'); await page.fill('#buyForm [name=rrp]', '$59'); await page.selectOption('#buyForm [name=category]', 'Home'); await page.click('#buyForm button.btn');
      await page.waitForFunction(() => /buy list/.test(document.getElementById('toast').textContent));
      const bw = writes(w).pop();
      check('quick add: new buy POSTs to buys with price and stage', bw.table === 'buys' && bw.body[0].item === 'Doormat' && bw.body[0].rrp === 59 && bw.body[0].category === 'Home' && bw.body[0].stage === 'Researched', bw.body);
      await page.click('[data-mode="catch"]'); await page.waitForSelector('#evForm');
      check('quick add: catch-up form starts as a Catch-up', await page.inputValue('#evForm [name=kind]') === 'Catch-up');
      check('quick add: four section tiles in a 2 by 2 grid', await page.evaluate(() => { const t = [...document.querySelectorAll('.tile:not(.wide)')].map(x => x.getBoundingClientRect()); return t.length === 4 && Math.abs(t[0].width - t[1].width) < 2 && Math.abs(t[0].top - t[1].top) < 2 && Math.abs(t[2].top - t[3].top) < 2; }));
      await page.click('[data-mode="log"]'); await page.waitForSelector('#logForm');
      check('quick add: day log form, no horizontal scroll', await noScroll(page));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-add-390.png'), fullPage: true });
    } });
    await scenario(b, 'phone calendar', { vp, url: 'https://brain.test/hub.html#calendar', run: async (page) => {
      await page.waitForSelector('.wk.open');
      check('phone: Calendar weeks have no horizontal scroll', await noScroll(page));
      check('phone: add panel hidden until Add', await page.locator('.calpanel').isHidden());
      await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-390.png'), fullPage: true });
      const busy = await page.evaluate(() => [...document.querySelectorAll('.wk:not(.open) button.dots')].find(b => b.querySelector('i')).dataset.calday);
      await page.click(`.wk:not(.open) button.dots[data-calday="${busy}"]`); await page.waitForSelector('.dayp');
      check('phone: day panel opens full width, no horizontal scroll', await noScroll(page) && await page.evaluate(() => { const p = document.querySelector('.dayp').getBoundingClientRect(), wk = document.querySelector('.dayp').parentElement.getBoundingClientRect(); return Math.abs(p.width - wk.width) < 2; }));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-daypanel-390.png'), fullPage: true });
      await page.click('.dayp [data-addon]'); await page.waitForSelector('#calAdd');
      check('phone: Add on this day opens the form with that date', await page.locator('.calpanel').isVisible() && await page.inputValue('#calAdd [name=date]') === busy && await noScroll(page));
      await page.screenshot({ path: path.join(OUT, 'shot-hub-cal-add-390.png'), fullPage: true });
      await page.click('[data-calpanel]'); await page.waitForFunction(() => !document.querySelector('.calwrap.panel-open'));
      await page.click('[data-calpanel]'); await page.waitForSelector('#calAdd');
      check('phone: Add opens the panel, no horizontal scroll', await noScroll(page));
      for (const v of ['months', 'year']) { await page.click(`[data-calview="${v}"]`); await page.waitForTimeout(100); check('phone: ' + v + ' has no horizontal scroll', await noScroll(page)); }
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
