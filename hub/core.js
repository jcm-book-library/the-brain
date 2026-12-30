/* Life Hub: shared core. Sign-in, the data layer, helpers and the shell (sidebar, search, routing).
   Same Supabase project, schema and sign-in as The Brain (index.html). Each section loads only the tables it needs. */
'use strict';

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
const todayIso = () => iso(new Date());
const dayDiff = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);
const fmt = (s, o) => fromIso(s).toLocaleDateString('en-AU', o);
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = x => Math.round(x).toLocaleString('en-AU');
const CATS = ['Fitness', 'Work', 'Home', 'Social', 'Sport', 'Other'];
const NO_YEAR = 1904; // birthdays saved without a year use 1904, as in The Brain
const MOODS = [['G', 'Good', '#d4eed6'], ['F', 'Fair', '#d6e8fb'], ['P', 'Poor', '#fbe3c8'], ['B', 'Bad', '#f7d3d3']];
/* The ★ event marker lives at the end of the Plan type text (same rule as The Brain). */
const hasStar = t => /★\s*$/.test(t || '');
const plainType = t => String(t || '').replace(/\s*★\s*$/, '').trim();
const withStar = (t, on) => on ? (plainType(t) + ' ★').trim() : plainType(t);
const isMulti = p => !!(p.end_date && p.end_date > p.date);
function normTime(s) {
  s = (s || '').trim().toLowerCase().replace(/\s*\(.*\)\s*$/, '').replace(/\./g, ':'); if (!s) return '';
  const m = s.match(/^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?$/); if (!m) return s;
  let h = Number(m[1]), mi = m[2] ? Number(m[2]) : 0;
  if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0;
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : s;
}
/* ---------- dates in a field show as "3 Jan 2027" so the order can never be misread; typing 3/1/27, 03-01-2027 or 3 jan 27
   all work (day first). The browser's own date field follows the browser's language, so it only supplies the pop-up
   calendar. dateField() keeps the ISO value in a hidden input under the field's name. ---------- */
const AU_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const auDate = s => /^\d{4}-\d{2}-\d{2}/.test(s || '') ? `${Number(s.slice(8, 10))} ${AU_MON[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}` : '';
function parseAu(s) {
  s = String(s || '').trim(); if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  let m = s.match(/^(\d{1,2})\s*[/.\- ]\s*(\d{1,2})(?:\s*[/.\- ]\s*(\d{4}|\d{2}))?$/);
  const w = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*[/.\- ]?\s*([a-z]{3,9})\.?(?:\s*[/.\-, ]\s*(\d{4}|\d{2}))?$/i);
  if (!m && w) { const i = AU_MON.findIndex(x => x.toLowerCase() === w[2].slice(0, 3).toLowerCase()); if (i >= 0) m = [s, w[1], String(i + 1), w[3]]; }
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]); let y = m[3] ? Number(m[3]) : new Date().getFullYear(); if (y < 100) y += 2000;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? iso(dt) : null;
}
const CAL_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
function dateField(name, value, o = {}) {
  const v = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : '';
  return `<span class="datef"><input name="${name}_au" value="${auDate(v)}" placeholder="3 Jan 2027" autocomplete="off" data-dateau="${name}"${o.required ? ' required' : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>`
    + `<button type="button" class="datebtn" data-datepick="${name}" aria-label="Pick a date">${CAL_ICON}</button>`
    + `<input type="date" class="datepick" tabindex="-1" aria-hidden="true" value="${v}"><input type="hidden" name="${name}" value="${v}"></span>`;
}
function setDateField(wrap, isoVal, from) {
  const txt = wrap.querySelector('[data-dateau]'), pick = wrap.querySelector('.datepick'), hid = wrap.querySelector('input[type=hidden]');
  if (from !== 'text') txt.value = auDate(isoVal);
  pick.value = isoVal || ''; hid.value = isoVal || '';
  hid.dispatchEvent(new Event('input', { bubbles: true }));
}
document.addEventListener('input', e => {
  const t = e.target, wrap = t.closest && t.closest('.datef'); if (!wrap) return;
  if (t.matches('[data-dateau]')) { const v = parseAu(t.value); t.setCustomValidity(v === null ? 'Type the date day first, like 3/1/2027 or 3 Jan 2027' : ''); setDateField(wrap, v || '', 'text'); }
  else if (t.classList.contains('datepick')) { wrap.querySelector('[data-dateau]').setCustomValidity(''); setDateField(wrap, t.value, 'pick'); }
});
document.addEventListener('change', e => { const t = e.target; if (t.classList && t.classList.contains('datepick')) { t.closest('.datef').querySelector('[data-dateau]').setCustomValidity(''); setDateField(t.closest('.datef'), t.value, 'pick'); } });
document.addEventListener('focusout', e => { const t = e.target; if (t.matches && t.matches('[data-dateau]')) { const v = parseAu(t.value); if (v) t.value = auDate(v); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-datepick]'); if (!b) return;
  const p = b.parentNode.querySelector('.datepick');
  try { p.showPicker(); } catch (x) { p.focus(); p.click(); }
});
/* Times show 24-hour with the 12-hour time in brackets: "19:15 (7:15pm)". Forms hold the plain "19:15". */
function showTime(t) {
  const m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return t || '';
  const h = Number(m[1]), ap = h < 12 ? 'am' : 'pm', h12 = h % 12 || 12;
  return `${m[1]}:${m[2]} (${h12}${m[2] === '00' ? '' : ':' + m[2]}${ap})`;
}

/* ---------- Supabase sign-in (shared by every jcm-book-library app: one session, refreshes inside one Web Lock) ---------- */
// The publishable key is meant to be public: Row Level Security only lets a signed-in owner see their own rows.
const SB = { url: 'https://apeflgdzclpxiktaxyfk.supabase.co', key: 'sb_publishable_AHVRXW-Zi3lLaHilBab1Sg_fPzPvWcg', schema: 'brain', sesKey: 'jcm-sb-session', lock: 'jcm-sb-refresh' };
(function moveOldSession() {
  try {
    const old = localStorage.getItem('brain-sb-session');
    if (old == null) return;
    if (localStorage.getItem(SB.sesKey) == null) localStorage.setItem(SB.sesKey, old);
    localStorage.removeItem('brain-sb-session');
  } catch (e) {}
})();
const withLock = fn => (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) ? navigator.locks.request(SB.lock, fn) : fn();
const jwtClaims = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } };
const back = () => location.origin + location.pathname;
const sb = {
  ses() { try { return JSON.parse(localStorage.getItem(SB.sesKey) || 'null'); } catch (e) { return null; } },
  keep(b) { const s = { at: b.access_token, rt: b.refresh_token, exp: Date.now() + (Number(b.expires_in || 3600) - 60) * 1000, email: jwtClaims(b.access_token).email || '' };
    try { localStorage.setItem(SB.sesKey, JSON.stringify(s)); } catch (e) {} return s; },
  forget() { try { localStorage.removeItem(SB.sesKey); } catch (e) {} },
  signedIn() { const s = this.ses(); return !!(s && s.rt); },
  async emailLink(email) {
    const r = await fetch(`${SB.url}/auth/v1/otp?redirect_to=${encodeURIComponent(back())}`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, create_user: false }) });
    if (r.ok) return;
    const b = await r.json().catch(() => ({}));
    throw { message: r.status === 429 ? 'too many emails for now. Wait an hour, or use the last link you were sent.' : (b.msg || b.message || b.error_description || 'HTTP ' + r.status) };
  },
  async signInPassword(email, password) {
    const r = await fetch(`${SB.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok || !b.access_token) throw { message: r.status === 429 ? 'too many tries. Wait a few minutes and try again.' : r.status >= 500 ? 'Supabase had a problem (HTTP ' + r.status + '). Try again shortly.' : 'that email and password didn\'t match.' };
    return this.keep(b);
  },
  signIn() { location.href = `${SB.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back())}`; },
  async signOut() { const s = this.ses(); this.forget();
    if (s) try { await fetch(`${SB.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + s.at } }); } catch (e) {} },
  fromRedirect() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.has('access_token') && !h.has('error_description')) return null;
    history.replaceState(null, '', location.pathname + location.search);
    if (h.get('access_token')) { const s = this.keep(Object.fromEntries(h)); return { ok: true, email: s.email }; }
    return { ok: false, message: h.get('error_description').replace(/\+/g, ' ') };
  },
  async token(force) {
    const s0 = this.ses();
    if (!s0 || !s0.rt) { signedOut(); throw { code: 'signin' }; }
    if (!force && s0.exp > Date.now()) return s0.at;
    if (!this._ref) this._ref = withLock(async () => {
      const s = this.ses();                                  // re-read: another app may have refreshed while we waited
      if (!s || !s.rt) { signedOut(); throw { code: 'signin' }; }
      if (s.at !== s0.at && s.exp > Date.now()) return s.at;
      const r = await fetch(`${SB.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.rt }) });
      const b = await r.json().catch(() => ({}));
      if (r.ok && b.access_token) return this.keep(b).at;
      if (r.status === 400 || r.status === 401 || r.status === 403) {
        const now = this.ses();
        if (now && now.rt && now.rt !== s.rt && now.exp > Date.now()) return now.at;
        this.forget(); signedOut(); throw { code: 'signin' };
      }
      throw { code: 'api', message: b.msg || b.error_description || 'Supabase sign-in HTTP ' + r.status };
    }).finally(() => { this._ref = null; });
    return this._ref;
  },
  async api(path, opts = {}, retried) {
    const t = await this.token(), sc = opts.schema || SB.schema;
    const o = { method: opts.method || 'GET', headers: { apikey: SB.key, Authorization: 'Bearer ' + t, 'Accept-Profile': sc, 'Content-Profile': sc } };
    if (opts.prefer) o.headers.Prefer = opts.prefer;
    if (opts.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
    const res = await fetch(`${SB.url}/rest/v1/${path}`, o);
    if (res.status === 401 && !retried) { await this.token(true); return this.api(path, opts, true); }
    const txt = await res.text(), body = txt ? (() => { try { return JSON.parse(txt); } catch (e) { return txt; } })() : null;
    if (!res.ok) throw { code: 'api', message: (body && (body.message || body.msg)) || 'Supabase HTTP ' + res.status };
    return body;
  }
};

/* ---------- data layer ----------
   Rows are kept as Supabase returns them (table column names). Sections call hub.need([...tables]) before drawing;
   saves update the rows in place from what Supabase sends back, so nothing reloads after a save. */
const hub = {
  rows: {}, loadedAt: {}, feed: null,
  async readTable(t) {
    const rows = [], page = 1000;
    for (let from = 0; ; from += page) {
      const got = await sb.api(`${t}?select=*&order=row_id&limit=${page}&offset=${from}`);
      rows.push(...got); if (got.length < page) break;
    }
    return rows;
  },
  async need(tables, force) {
    const want = tables.filter(t => force || !this.rows[t]);
    await Promise.all(want.map(async t => { this.rows[t] = await this.readTable(t); this.loadedAt[t] = Date.now(); }));
  },
  /* Pages from The Library (view shared.activity): read-only, shown where no pages were typed, never written anywhere. */
  async needFeed(force) {
    if (this.feed && !force) return;
    const feed = new Map();
    try {
      const page = 1000;
      for (let from = 0; ; from += page) {
        const got = await sb.api(`activity?select=date,amount&app=eq.books&order=date,logged_at&limit=${page}&offset=${from}`, { schema: 'shared' });
        if (!Array.isArray(got)) throw new Error('unexpected reply');
        got.forEach(r => { const d = String(r.date || '').slice(0, 10), n = Number(r.amount); if (d && Number.isFinite(n)) feed.set(d, (feed.get(d) || 0) + n); });
        if (got.length < page) break;
      }
    } catch (e) { console.warn('Pages from The Library could not be read; showing typed pages only.', (e && e.message) || e); }
    this.feed = feed;
  },
  async add(t, obj) {
    const got = await sb.api(t, { method: 'POST', body: [obj], prefer: 'return=representation' });
    const row = got && got[0]; if (!row) throw { code: 'api', message: 'Supabase did not confirm the save. Reload and check.' };
    (this.rows[t] = this.rows[t] || []).push(row); return row;
  },
  async patch(t, row, changes) {
    const got = await sb.api(`${t}?row_id=eq.${row.row_id}`, { method: 'PATCH', body: changes, prefer: 'return=representation' });
    if (!got || got.length !== 1) { this.rows[t] = null; throw { code: 'api', message: 'that item was changed or removed elsewhere. Reloaded. Try again.' }; }
    const list = this.rows[t] || [], i = list.findIndex(r => r.row_id === row.row_id);
    if (i >= 0) list[i] = got[0]; return got[0];
  },
  async del(t, row) {
    const got = await sb.api(`${t}?row_id=eq.${row.row_id}`, { method: 'DELETE', prefer: 'return=representation' });
    if (!got || got.length !== 1) { this.rows[t] = null; throw { code: 'api', message: 'that item was already removed elsewhere. Reloaded.' }; }
    this.rows[t] = (this.rows[t] || []).filter(r => r.row_id !== row.row_id);
  },
  setting(k, d) { const r = (this.rows.settings || []).find(x => x.key === k); return r && r.value !== '' && r.value != null ? r.value : d; }
};

/* ---------- shared derived data ---------- */
const planOn = d => (hub.rows.plan || []).filter(p => p.date && p.date <= d && (p.end_date || p.date) >= d)
  .sort((a, b) => (isMulti(b) - isMulti(a)) || (a.time || '99').localeCompare(b.time || '99') || CATS.indexOf(a.category) - CATS.indexOf(b.category) || String(a.title).localeCompare(String(b.title)));
/* A day's item as one line, time first: "7:15pm BBL". */
const timedLabel = p => (p.time && !isMulti(p) ? showTime(p.time) + ' ' : '') + (hasStar(p.type) ? '★ ' : '') + p.title;
function paydays(from, days) {
  const a = String(hub.setting('payday_anchor', '2026-01-09')).slice(0, 10), every = Number(hub.setting('payday_every', 14)) || 14, out = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a)) return out;
  let k = ((every - (dayDiff(a, from) % every)) % every + every) % every;
  for (; k <= days; k += every) out.push(addDays(from, k));
  return out;
}
function nextBday(p, from) {
  if (!p.birthday) return null;
  const [by, m, d] = p.birthday.split('-').map(Number), y = Number(from.slice(0, 4));
  let n = `${y}-${pad(m)}-${pad(d)}`; if (n < from) n = `${y + 1}-${pad(m)}-${pad(d)}`;
  const turning = by > NO_YEAR && by < y - 1 ? Number(n.slice(0, 4)) - by : null;
  return { date: n, days: dayDiff(from, n), turning };
}
const pagesOn = d => { const r = (hub.rows.log || []).find(x => x.date === d); if (r && r.pages != null) return Number(r.pages); const f = hub.feed && hub.feed.get(d); return f == null ? null : f; };

/* ---------- weather (Open-Meteo, no key; cached 3 hours, shared cache with The Brain) ---------- */
async function loadWeather() {
  const lat = hub.setting('weather_lat', -37.8136), lon = hub.setting('weather_lon', 144.9631), ck = 'brain_wx_' + lat + '_' + lon;
  try { const c = JSON.parse(localStorage.getItem(ck) || 'null'); if (c && c.at > Date.now() - 3 * 3600e3) { hub.wx = c.wx; return; } } catch (e) {}
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=Australia%2FMelbourne&past_days=7&forecast_days=14`;
    const d = (await (await fetch(url)).json()).daily, wx = {};
    d.time.forEach((t, i) => { wx[t] = { max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_probability_max[i], code: d.weathercode[i] }; });
    hub.wx = wx; try { localStorage.setItem(ck, JSON.stringify({ at: Date.now(), wx })); } catch (e) {}
  } catch (e) { hub.wx = {}; }
}
function wxWord(c) {
  if (c == null) return '';
  if (c === 0) return 'Clear'; if (c <= 2) return 'Partly cloudy'; if (c === 3) return 'Cloudy'; if (c <= 48) return 'Fog';
  if (c <= 57) return 'Drizzle'; if (c <= 67) return 'Rain'; if (c <= 77) return 'Snow'; if (c <= 82) return 'Showers'; return 'Storms';
}
function wxHtml(size) {
  const w = hub.wx && hub.wx[todayIso()]; if (!w) return '';
  const sun = w.code != null && w.code <= 2;
  const icon = sun
    ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#c98a2b" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`
    : `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#6b7a99" stroke-width="2" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/></svg>`;
  return `<span class="wx">${icon}<span>${Math.round(w.max)}° ${esc(wxWord(w.code))}</span></span>`;
}

const wxSlot = size => `<span data-wx="${size}">${hub.wx ? wxHtml(size) : ''}</span>`;
function fillWx() { document.querySelectorAll('[data-wx]').forEach(s => { s.innerHTML = wxHtml(Number(s.dataset.wx)); }); }

/* ---------- shell ---------- */
const SECTIONS = [
  { key: 'today', label: 'Today' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'money', label: 'Money' },
  { key: 'people', label: 'Family & Friends' },
  { key: 'fitness', label: 'Fitness' },
  { key: 'notes', label: 'Notes' }
];
const views = {};          // filled by each section file: views[key] = { tables: [...], draw(main) }
const ui = { q: '' };
const route = () => { const h = location.hash.replace(/^#/, '').split('/')[0]; return h === 'add' || views[h] || SECTIONS.some(s => s.key === h) ? h : 'today'; };

function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.dataset.bad = bad ? '1' : ''; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 2500);
}
function fail(e) {
  if (e && e.code === 'signin') return;
  console.warn(e); const m = String((e && e.message) || e);
  toast(/staple/i.test(m) && /column/i.test(m) ? 'Staples need one more Supabase step: run supabase/09-life-hub-staples.sql in the SQL Editor, then try again.' : 'Couldn\'t save: ' + m, true);
  if (hub.rows && Object.values(hub.rows).some(v => v === null)) draw();
}
function navCounts() {
  const t = todayIso(), out = {};
  if (hub.rows.plan) { const n = planOn(t).filter(p => !p.done).length; out.calendar = n ? n + ' today' : ''; }
  if (hub.rows.notes) { const n = hub.rows.notes.filter(x => !x.status).length; out.notes = n ? String(n) : ''; }
  const due = window.peopleDueCount ? window.peopleDueCount() : null; if (due) out.people = due + ' due';
  return out;
}
function drawNav() {
  const cur = ui.q ? '' : route(), c = navCounts();
  $('navList').innerHTML = SECTIONS.map(s => `<a href="#${s.key}" class="nav${s.key === cur ? ' on' : ''}" data-nav="${s.key}"${s.key === cur ? ' aria-current="page"' : ''}><span>${esc(s.label)}</span><span class="cnt">${esc(c[s.key] || '')}</span></a>`).join('');
}
async function draw() {
  if (!sb.signedIn()) return signedOut();
  document.body.dataset.view = route();
  $('signin').hidden = true; $('app').hidden = false;
  drawNav();
  const main = $('main');
  if (ui.q) return drawSearch(main);
  const r = route(), v = views[r === 'add' ? 'add' : r];
  if (!v) return;
  const need = (v.tables || []).filter(t => !hub.rows[t]);
  if (need.length || (v.feed && !hub.feed)) {
    if (!main.dataset.loading) main.innerHTML = '<p class="muted" id="loading">Loading…</p>';
    try { await Promise.all([hub.need(v.tables || []), v.feed ? hub.needFeed() : null]); }
    catch (e) { if (e && e.code === 'signin') return; const m = String((e && e.message) || e);
      if (/could not find the table|does not exist|schema cache/i.test(m)) { main.innerHTML = `<h1>${esc((SECTIONS.find(s => s.key === r) || {}).label || '')}</h1><p class="err">This section needs its Supabase tables. Run supabase/07-life-hub-drop2.sql in the SQL Editor, then try again.</p><button type="button" class="btn" data-act="reload">Try again</button>`; return; }
      main.innerHTML = `<p class="err">Couldn't load: ${esc(m)}</p><button type="button" class="btn" data-act="reload">Try again</button>`; return; }
    if (route() !== r) return;
    drawNav();
  }
  v.draw(main);
}

/* Find anything: plan items, notes and people, from whatever is loaded (all three are loaded on first search). */
async function drawSearch(main) {
  const q = ui.q.trim().toLowerCase();
  if (!hub.rows.plan || !hub.rows.notes || !hub.rows.people) {
    main.innerHTML = '<p class="muted">Searching…</p>';
    try { await hub.need(['plan', 'notes', 'people']); await hub.need(['buys']).catch(() => { hub.rows.buys = hub.rows.buys || []; }); } catch (e) { main.innerHTML = `<p class="err">${esc((e && e.message) || e)}</p>`; return; }
    if (!ui.q) return draw();
  }
  const hit = s => String(s || '').toLowerCase().includes(q), res = [];
  (hub.rows.plan || []).filter(p => hit(p.title) || hit(p.notes)).forEach(p => res.push({ sec: 'Calendar', date: p.date, text: p.title, sub: p.notes, href: '#calendar/' + (p.date || '') }));
  (hub.rows.notes || []).filter(n => n.status !== 'gone' && (hit(n.note) || hit(n.topic))).forEach(n => res.push({ sec: 'Notes', date: n.date, text: n.note, sub: n.status === 'kept' ? n.kept_as : n.status === 'sent' ? 'Sent' : 'Inbox', href: '#notes' }));
  (hub.rows.buys || []).filter(b => hit(b.item) || hit(b.note) || hit(b.project)).forEach(b => res.push({ sec: 'Money', date: b.bought_on || '', text: b.item, sub: [b.category, b.stage].filter(Boolean).join(' · '), href: '#money' }));
  (hub.rows.people || []).filter(p => hit(p.name) || hit(p.notes) || hit(p.groups)).forEach(p => res.push({ sec: 'Family & Friends', date: '', text: p.name, sub: p.groups, href: '#people' }));
  res.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  main.innerHTML = `<header class="head"><h1>Find: ${esc(ui.q)}</h1><button type="button" class="btn ghost" data-act="clearq">Clear</button></header>
    <section class="sec"><h2>${res.length} found</h2>${res.slice(0, 100).map(r => `<a class="row link" href="${esc(r.href)}" data-act="clearq"><span class="when">${r.date ? esc(fmt(r.date, { day: 'numeric', month: 'short', year: 'numeric' })) : ''}</span><span class="grow">${esc(String(r.text).split('\n')[0])}<span class="muted"> ${r.sub ? '· ' + esc(String(r.sub).split('\n')[0]) : ''}</span></span><span class="tag">${esc(r.sec)}</span></a>`).join('')}</section>`;
}

function signedOut() {
  document.body.dataset.view = 'signin';
  $('app').hidden = true; $('signin').hidden = false;
}

document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'clearq') { ui.q = ''; $('q').value = ''; if (a.tagName !== 'A') draw(); return; }
  if (act === 'reload') { draw(); return; }
  if (act === 'google') { sb.signIn(); return; }
  if (act === 'signout') { await sb.signOut(); hub.rows = {}; hub.feed = null; signedOut(); return; }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'pwForm') return;
  e.preventDefault();
  const em = $('siEmail').value.trim(), pw = $('siPw').value;
  if (!em) { $('siMsg').textContent = 'Type your email first.'; return; }
  try {
    if (pw) { await sb.signInPassword(em, pw); $('siMsg').textContent = ''; draw(); }
    else { await sb.emailLink(em); $('siMsg').textContent = 'Check your email and open the link on this device.'; }
  } catch (x) { $('siMsg').textContent = 'Couldn\'t sign in: ' + ((x && x.message) || x); }
});
window.addEventListener('hashchange', () => { if (ui.q) { ui.q = ''; $('q').value = ''; } draw(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !sb.signedIn()) return;
  const old = Object.keys(hub.rows).filter(t => hub.rows[t] && Date.now() - (hub.loadedAt[t] || 0) > 60000);
  if (old.length && !document.querySelector('.editing')) { old.forEach(t => { hub.rows[t] = null; }); hub.feed = null; draw(); }
});

async function start() {
  const back = sb.fromRedirect();
  if (back && !back.ok) { signedOut(); $('siMsg').textContent = 'Sign-in didn\'t finish: ' + back.message; return; }
  $('q').addEventListener('input', e => { ui.q = e.target.value; clearTimeout(start._q); start._q = setTimeout(draw, 150); });
  if (!sb.signedIn()) return signedOut();
  await draw();
  try { await hub.need(['settings']); } catch (e) {}
  loadWeather().then(fillWx);
  hub.need(['plan', 'notes', 'people']).then(drawNav).catch(() => {});
}
