/* Life Hub: the front page (Today) and the phone quick-add page (#add). */
'use strict';

const TAG_CLASS = { Event: 'ev', Away: 'away', Pay: 'pay', Birthday: 'bday', Holiday: 'hol', 'Catch-up': 'soc', Fitness: 'fit', Work: 'work', Home: 'home', Social: 'soc', Sport: 'sport', Other: 'oth', Routine: 'fit' };
const tagOf = p => kindOf(p);
const tagHtml = t => `<span class="tag t-${TAG_CLASS[t] || 'oth'}">${esc(t)}</span>`;
const longDate = d => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
const awayWord = n => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days';

/* Birthdays and paydays on one day, as plain entries for the day lists. */
function extrasOn(d) {
  const out = [], hol = holidayOn(d);
  if (hol) out.push({ label: hol, tag: 'Holiday' });
  (hub.rows.people || []).forEach(p => { const b = nextBday(p, d); if (b && b.date === d) out.push({ label: p.name + ' birthday' + (b.turning ? ' (' + b.turning + ')' : ''), tag: 'Birthday' }); });
  if (paydays(d, 0).length) out.push({ label: 'Pay day', tag: 'Pay' });
  return out;
}

/* ---------- Victorian public holidays, worked out per year (no data needed) ---------- */
const _hol = {};
function holidays(y) {
  if (_hol[y]) return _hol[y];
  const h = {}, d = (m, day) => `${y}-${pad(m)}-${pad(day)}`, wd = s => fromIso(s).getDay();
  const nthMon = (m, n) => { const first = new Date(y, m - 1, 1), off = (8 - first.getDay()) % 7; return d(m, 1 + off + 7 * (n - 1)); };
  const nextWeekday = s => { let x = addDays(s, 1); while ([0, 6].includes(wd(x)) || h[x]) x = addDays(x, 1); return x; };
  const fixed = (s, name) => { h[s] = name; if ([0, 6].includes(wd(s))) h[nextWeekday(s)] = name + ' (obs.)'; };
  fixed(d(1, 1), 'New Year’s Day'); fixed(d(1, 26), 'Australia Day');
  h[nthMon(3, 2)] = 'Labour Day';
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    hh = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451),
    em = Math.floor((hh + l - 7 * m + 114) / 31), ed = ((hh + l - 7 * m + 114) % 31) + 1, easter = d(em, ed);
  h[addDays(easter, -2)] = 'Good Friday'; h[addDays(easter, -1)] = 'Easter Saturday'; h[easter] = 'Easter Sunday'; h[addDays(easter, 1)] = 'Easter Monday';
  h[d(4, 25)] = 'Anzac Day';
  h[nthMon(6, 2)] = 'King’s Birthday';
  const nov1 = new Date(y, 10, 1); h[d(11, 1 + (9 - nov1.getDay()) % 7)] = 'Melbourne Cup';
  h[d(12, 25)] = 'Christmas Day'; h[d(12, 26)] = 'Boxing Day';
  [[d(12, 25), 'Christmas'], [d(12, 26), 'Boxing Day']].forEach(([s, n]) => { if ([0, 6].includes(wd(s))) { let x = d(12, 27); while ([0, 6].includes(wd(x)) || h[x]) x = addDays(x, 1); h[x] = n + ' (obs.)'; } });
  return (_hol[y] = h);
}
const holidayOn = s => holidays(Number(s.slice(0, 4)))[s] || '';

/* ---------- kinds of calendar item (the type text and category underneath stay as The Brain keeps them) ---------- */
const KINDS = ['Event', 'Away', 'Catch-up', 'Sport', 'Fitness', 'Work', 'Home', 'Other'];
function kindOf(p) {
  if (hasStar(p.type)) return 'Event';
  const t = plainType(p.type);
  if (t === 'Travel') return 'Away';
  if (t === 'Catch up') return 'Catch-up';
  return CATS.includes(p.category) ? p.category : 'Other';
}
/* The type and category to save for a kind; an unchanged kind keeps what the item already had. */
function kindFields(kind, was) {
  if (was && kindOf(was) === kind) return {};
  const base = was ? plainType(was.type) : '', keep = base === 'Travel' || base === 'Catch up' ? '' : base;
  if (kind === 'Event') return { type: withStar(keep, true), category: (was && was.category) || 'Social' };
  if (kind === 'Away') return { type: 'Travel', category: (was && was.category) || 'Other' };
  if (kind === 'Catch-up') return { type: 'Catch up', category: 'Social' };
  return { type: keep, category: kind };
}
const personName = id => { const p = (hub.rows.people || []).find(x => x.id === id); return p ? p.name : ''; };
const peopleIds = p => String((p && p.people) || '').split(';').map(x => x.trim()).filter(Boolean);
const peopleNames = p => peopleIds(p).map(personName).filter(Boolean).join(', ');
/* Ticking off an item with people on it counts as contact: last contact moves up to that day (never back, never past today). */
async function contactMade(ids, day) {
  if (!ids.length) return;
  await hub.need(['people']);
  const d = !day || day > todayIso() ? todayIso() : day;
  for (const id of ids) { const p = (hub.rows.people || []).find(x => x.id === id); if (p && (!p.last_seen || p.last_seen < d)) await hub.patch('people', p, { last_seen: d }); }
}
/* Non-routine plan items on any of the days from a to b, apart from one row. */
function clashes(a, b, skipRow) {
  if (!a) return [];
  const end = b && b > a ? b : a, seen = new Set(), out = [];
  (hub.rows.plan || []).forEach(p => { if (p.row_id !== skipRow && p.date && plainType(p.type) !== 'Routine' && p.date <= end && (p.end_date || p.date) >= a && !seen.has(p.id)) { seen.add(p.id); out.push(p.title); } });
  return out;
}
const clashText = (a, b, skip) => { const c = clashes(a, b, skip); return 'On ' + (b && b > a ? 'those dates' : 'that day') + ': ' + (c.length ? c.slice(0, 4).join(', ') + (c.length > 4 ? ' and ' + (c.length - 4) + ' more' : '') : 'nothing else on'); };
/* Everything already on the chosen day (or each day of a range, up to two weeks), as a readable list beside the form. */
function clashHtml(a, b, skip) {
  if (!a || typeof dayItems !== 'function') return esc(clashText(a, b, skip));
  const end = b && b > a ? (dayDiff(a, b) > 13 ? addDays(a, 13) : b) : a, multi = end > a, rows = [];
  for (let d = a; d <= end; d = addDays(d, 1)) dayItems(d).filter(x => !x.row || x.row !== skip).forEach(x => rows.push({ d, ...x }));
  const shown = rows.slice(0, 12);
  return `<div class="onhead">On ${multi ? 'those dates' : 'that day'}</div>${shown.length ? `<ul class="onlist">${shown.map(x => `<li${x.done ? ' class="done"' : ''}><i style="background:${kc(x.kind)[2]}"></i>${multi ? `<span class="ond">${esc(fmt(x.d, { weekday: 'short', day: 'numeric' }))}</span>` : ''}<span>${esc(x.label)}</span></li>`).join('')}</ul>${rows.length > 12 ? `<div class="sub">and ${rows.length - 12} more</div>` : ''}` : '<div class="sub">Nothing else on</div>'}`;
}

/* ---------- the event form (Calendar, phone quick-add and Notes → Calendar) ---------- */
function eventFormHtml(p = {}, id = 'evForm') {
  const kind = p.row_id ? kindOf(p) : (p._kind || 'Other'), ids = peopleIds(p);
  return `<form id="${id}" class="form" data-form="event"${p.row_id ? ` data-row="${p.row_id}"` : ''}>
    <label>What<input name="title" required value="${esc(p.title || '')}" autocomplete="off"></label>
    <div class="two"><label>From${dateField('date', p.date || todayIso(), { required: true })}</label>
    <label>To (optional)${dateField('end', p.end_date || '')}</label></div>
    <div class="two"><label>Time (optional)<input name="time" value="${esc(showTime(p.time) || '')}" autocomplete="off"></label>
    <label>Kind<select name="kind">${KINDS.map(k => `<option${k === kind ? ' selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <div class="ppl"><span class="sub">People</span><span class="pchips">${ids.map(i => `<button type="button" class="chip on" data-unperson="${esc(i)}" aria-label="Remove ${esc(personName(i) || i)}">${esc(personName(i) || i)} ×</button>`).join('')}</span>
      <input name="who" list="peopleList" placeholder="Add a person" aria-label="Add a person" autocomplete="off"><input type="hidden" name="people" value="${esc(ids.join(';'))}"></div>
    <datalist id="peopleList">${(hub.rows.people || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    <label>Notes<input name="notes" value="${esc(p.notes || '')}" autocomplete="off"></label>
    <div class="clash" data-clash aria-live="polite">${clashHtml(p.date || todayIso(), p.end_date, p.row_id)}</div>
    <div class="actions"><button class="btn">Save</button>${p._cancel ? '<button type="button" class="btn ghost" data-act="evCancel">Cancel</button>' : ''}</div>
  </form>`;
}
function readEventForm(f, was) {
  const v = n => f.elements[n].value.trim(), date = v('date'), end = v('end');
  const o = { title: v('title'), date, end_date: end && end > date ? end : null, time: normTime(v('time')), notes: v('notes'), people: v('people') || null, ...kindFields(v('kind'), was) };
  return was ? o : { id: newId('e'), done: false, countdown: false, type: '', category: 'Other', ...o };
}
function addPerson(f) {
  const who = f.elements.who, name = who.value.trim().toLowerCase(); if (!name) return;
  const p = (hub.rows.people || []).find(x => String(x.name).toLowerCase() === name); if (!p) return;
  const ids = f.elements.people.value.split(';').filter(Boolean); if (!ids.includes(p.id)) ids.push(p.id);
  f.elements.people.value = ids.join(';'); who.value = '';
  f.querySelector('.pchips').insertAdjacentHTML('beforeend', `<button type="button" class="chip on" data-unperson="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${esc(p.name)} ×</button>`);
}
document.addEventListener('change', e => { const f = e.target.closest('form[data-form="event"]'); if (f && e.target.name === 'who') addPerson(f); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.name === 'who' && e.target.closest('form[data-form="event"]')) { e.preventDefault(); addPerson(e.target.form); } });
document.addEventListener('input', e => { const f = e.target.closest('form[data-form="event"]'); if (f && (e.target.name === 'date' || e.target.name === 'end')) f.querySelector('[data-clash]').innerHTML = clashHtml(f.elements.date.value, f.elements.end.value, Number(f.dataset.row) || null); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-unperson]'); if (!b) return;
  const f = b.closest('form'); f.elements.people.value = f.elements.people.value.split(';').filter(x => x && x !== b.dataset.unperson).join(';'); b.remove();
});

/* ---------- the daily record (Today and phone) ---------- */
function logFormHtml(t = todayIso()) {
  const r = (hub.rows.log || []).find(x => x.date === t) || {}, pg = pagesOn(t);
  const num = (n, k, mode) => `<label>${n}<input name="${k}" inputmode="${mode}" value="${r[k] == null ? '' : esc(r[k])}" autocomplete="off"></label>`;
  return `<form id="logForm" class="form" data-date="${t}">
    <div class="sub">Mood</div>
    <div class="moods">${MOODS.map(([k, n, bg]) => `<button type="button" class="mood" data-mood="${k}" aria-pressed="${r.mood === k}" style="background:${bg}">${n}</button>`).join('')}</div>
    <div class="three">${num('Steps', 'steps', 'numeric')}${num('Km', 'km', 'decimal')}${num('Act mins', 'active_mins', 'numeric')}</div>
    <label>One line about today<input name="note" value="${esc(r.note || '')}" autocomplete="off"></label>
    <div class="sub">Pages read: <b>${pg == null ? '–' : nf0(pg)}</b>${r.pages == null && pg != null ? ' · from The Library' : ''}</div>
    <div class="actions"><button class="btn">Save</button></div>
  </form>`;
}
async function saveLog(f) {
  const t = f.dataset.date || todayIso(), r = (hub.rows.log || []).find(x => x.date === t);
  const n = k => { const s = f.elements[k].value.replace(/,/g, '').trim(); if (!s) return null; const x = Number(s); return Number.isFinite(x) ? x : null; };
  const m = f.querySelector('.mood[aria-pressed="true"]');
  const ch = { steps: n('steps'), km: n('km'), active_mins: n('active_mins'), mood: m ? m.dataset.mood : '', note: f.elements.note.value.trim() };
  if (r) await hub.patch('log', r, ch); else await hub.add('log', { date: t, ...ch });
  f.classList.remove('editing'); toast('Saved');
}

/* ---------- this month against goals ---------- */
function monthStat(k, label, t) {
  const ym = t.slice(0, 7), [y, m] = ym.split('-').map(Number), dim = new Date(y, m, 0).getDate(), day = Number(t.slice(8, 10));
  const goal = Number(((hub.rows.goals || []).find(x => Number(x.year) === y && Number(x.month) === m) || {})[k]) || null;
  let total = 0, n = 0;
  for (let d = 1; d <= day; d++) {
    const ds = `${ym}-${pad(d)}`, r = (hub.rows.log || []).find(x => x.date === ds);
    const v = k === 'pages' ? pagesOn(ds) : r && r[k] != null ? Number(r[k]) : null;
    if (v != null) { total += v; n++; }
  }
  const avg = n ? total / n : null, todayDone = (() => { const r = (hub.rows.log || []).find(x => x.date === t); return !!(r && r[k] != null); })();
  const left = dim - day + (todayDone ? 0 : 1), need = goal && left > 0 ? (k === 'km' ? Math.ceil((goal * (n + left) - total) / left * 10) / 10 : Math.ceil((goal * (n + left) - total) / left)) : null;
  const pct = goal && avg != null ? Math.round(avg / goal * 100) : null, up = pct != null && pct >= 100;
  const nf = k === 'km' ? x => (Math.round(x * 10) / 10).toLocaleString('en-AU', { minimumFractionDigits: 1 }) : nf0;
  const hint = !goal ? 'No goal set' : avg == null ? 'Nothing logged yet' : need != null && need > goal ? `${nf(need)} a day for the rest of the month reaches goal` : 'On goal';
  return `<div class="stat" data-stat="${k}"><div class="sline"><span class="sname">${label}</span><span class="spct">${pct == null ? '–' : pct + '%'}</span></div>
    <div class="sfig">${avg == null ? '–' : nf(avg)} a day${goal ? ' · goal ' + nf(goal) : ''}</div>
    <div class="bar"><i style="width:${Math.min(100, pct || 0)}%;background:${up ? '#4f9a62' : '#8b78d6'}"></i></div>
    <div class="sub">${esc(hint)}</div></div>`;
}

/* ---------- Today ---------- */
views.today = {
  tables: ['plan', 'log', 'goals', 'people', 'settings', 'notes'], feed: true,
  draw(main) {
    const t = todayIso();
    const today = planOn(t).map(p => `<div class="row${p.done ? ' done' : ''}"><input type="checkbox" data-done="${p.row_id}" aria-label="Done: ${esc(p.title)}"${p.done ? ' checked' : ''}>
      <span class="when">${esc(isMulti(p) ? 'All day' : showTime(p.time) || 'Any time')}</span><span class="grow">${hasStar(p.type) ? '★ ' : ''}${esc(p.title)}${peopleNames(p) ? ' · ' + esc(peopleNames(p)) : ''}${p.notes ? `<span class="muted"> · ${esc(p.notes)}</span>` : ''}</span>${tagHtml(tagOf(p))}${!p.done && !isMulti(p) ? `<button type="button" class="linkbtn push" data-push="${p.row_id}" aria-label="Move ${esc(p.title)} to tomorrow"><span class="pl">Tomorrow </span>→</button>` : '<span class="pushgap"></span>'}</div>`)
      .concat(extrasOn(t).map(x => `<div class="row"><span class="tickgap"></span><span class="when">All day</span><span class="grow">${esc(x.label)}</span>${tagHtml(x.tag)}<span class="pushgap"></span></div>`));
    const six = [1, 2, 3, 4, 5, 6].map(i => { const d = addDays(t, i), items = planOn(d).map(p => (hasStar(p.type) ? '★ ' : '') + p.title + (p.time && !isMulti(p) ? ', ' + showTime(p.time) : '')).concat(extrasOn(d).map(x => x.label));
      return `<div class="day${[0, 6].includes(fromIso(d).getDay()) ? ' wkend' : ''}"><div class="dname">${esc(fmt(d, { weekday: 'short', day: 'numeric' }))}</div>${items.map(x => `<div class="ditem">${esc(x)}</div>`).join('')}</div>`; });
    const end = addDays(t, 120), seen = new Set(), up = [];
    (hub.rows.plan || []).filter(p => p.date && p.date > t && p.date <= end && (hasStar(p.type) || isMulti(p) || p.countdown || plainType(p.type) === 'Travel'))
      .forEach(p => { if (!seen.has(p.id)) { seen.add(p.id); up.push({ date: p.date, label: p.title + (peopleNames(p) ? ' · ' + peopleNames(p) : ''), note: p.notes || '', tag: tagOf(p) }); } });
    paydays(addDays(t, 1), 44).forEach(d => up.push({ date: d, label: 'Pay day', note: '', tag: 'Pay' }));
    for (let i = 1; i <= 45; i++) { const d = addDays(t, i), h = holidayOn(d); if (h) up.push({ date: d, label: h, note: '', tag: 'Holiday' }); }
    (hub.rows.people || []).forEach(p => { const b = nextBday(p, addDays(t, 1)); if (b && b.days < 30) up.push({ date: b.date, label: p.name + ' birthday' + (b.turning ? ' (' + b.turning + ')' : ''), note: '', tag: 'Birthday' }); });
    up.sort((a, b) => a.date.localeCompare(b.date));
    main.innerHTML = `<header class="head"><h1>${esc(longDate(t))}</h1>${wxSlot(30)}</header>
      <section class="sec" aria-label="Capture"><form id="capForm" class="cap"><label for="cap" class="sub">Capture</label>
        <div class="line"><input id="cap" placeholder="Anything: an event, a buy, a catch-up or a note" autocomplete="off"><button class="btn">Add</button></div></form></section>
      <section class="sec" aria-label="Today"><h2>Today</h2>${today.join('') || '<p class="muted">Nothing on.</p>'}</section>
      <section class="sec" aria-label="Next 6 days"><h2>Next 6 days</h2><div class="six">${six.join('')}</div></section>
      <section class="sec" aria-label="Coming up"><h2>Coming up</h2>${up.slice(0, 10).map(x => `<div class="row"><span class="cdate">${esc(fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="grow">${esc(x.label)}${x.note ? `<span class="muted"> · ${esc(x.note)}</span>` : ''}</span>${tagHtml(x.tag)}<span class="away">${awayWord(dayDiff(t, x.date))}</span></div>`).join('') || '<p class="muted">Nothing in the next four months.</p>'}</section>
      <div class="pair">
        <section class="sec" aria-label="Daily record"><h2>Daily record</h2>${logFormHtml()}</section>
        <section class="sec" aria-label="This month"><h2>Where I'm at · this month</h2>${monthStat('steps', 'Steps', t)}${monthStat('pages', 'Pages', t)}${monthStat('active_mins', 'Active minutes', t)}</section>
      </div>`;
  }
};

/* ---------- phone quick-add ---------- */
const add = { mode: 'jot' };
views.add = {
  tables: ['plan', 'log', 'settings', 'notes', 'people', 'buys'], feed: true,
  draw(main) {
    const t = todayIso(), tile = (k, sec, label) => `<button type="button" class="tile${add.mode === k ? ' on' : ''}" data-mode="${k}"><span class="tsec">${sec}</span><span class="tlab">${label}</span></button>`;
    const form = add.mode === 'event' ? eventFormHtml({}, 'evForm') : add.mode === 'catch' ? eventFormHtml({ _kind: 'Catch-up' }, 'evForm') : add.mode === 'buy' ? buyFormHtml({}, 'buyForm') : add.mode === 'log' ? logFormHtml()
      : `<form id="jotForm" class="form"><label>Note<textarea name="note" rows="5" required></textarea></label><div class="actions"><button class="btn">Save</button></div></form>`;
    main.innerHTML = `<header class="phead"><div><div class="pdate">${esc(longDate(t))}</div>${wxSlot(16)}</div><a href="#today" class="open">Open hub ↗</a></header>
      <div class="tiles"><button type="button" class="tile wide${add.mode === 'jot' ? ' on' : ''}" data-mode="jot"><span class="tlab">Jot a note</span></button>
        ${tile('event', 'Calendar', 'Event')}${tile('buy', 'Money', 'New buy')}${tile('catch', 'Family &amp; Friends', 'Catch-up')}${tile('log', 'Fitness', 'Today’s numbers')}</div>
      <section class="sec pform"><h2>${{ event: 'New event', catch: 'New catch-up', buy: 'New buy', log: 'Today’s numbers' }[add.mode] || 'Jot a note'}</h2>${form}</section>`;
  }
};

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const mood = e.target.closest('.mood');
  if (mood) { mood.closest('form').querySelectorAll('.mood').forEach(b => b.setAttribute('aria-pressed', String(b === mood && b.getAttribute('aria-pressed') !== 'true'))); mood.closest('form').classList.add('editing'); return; }
  const tile = e.target.closest('[data-mode]');
  if (tile) { add.mode = tile.dataset.mode; draw(); return; }
  const push = e.target.closest('[data-push]');
  if (push) {
    const p = (hub.rows.plan || []).find(x => String(x.row_id) === push.dataset.push); if (!p) return;
    push.disabled = true;
    try {
      const to = addDays(p.date, 1); await hub.patch('plan', p, { date: to });
      // A ★ made from Money keeps its buy or payment in step with the calendar item.
      const kind = plainType(p.type);
      if (kind === 'Buy' || kind === 'Payment') {
        const t = kind === 'Buy' ? 'buys' : 'payments'; await hub.need([t]);
        const r = (hub.rows[t] || []).find(x => x.plan_id === p.id); if (r) await hub.patch(t, r, kind === 'Buy' ? { star_date: to } : { date: to });
      }
      drawNav(); draw(); toast('Moved to tomorrow: ' + p.title);
    }
    catch (x) { push.disabled = false; fail(x); }
    return;
  }
  const tick = e.target.closest('[data-done]');
  if (tick) {
    const p = (hub.rows.plan || []).find(x => String(x.row_id) === tick.dataset.done); if (!p) return;
    const on = tick.checked; tick.disabled = true;
    try { await hub.patch('plan', p, { done: on }); tick.closest('.row').classList.toggle('done', on); if (on) await contactMade(peopleIds(p), p.end_date || p.date); drawNav(); }
    catch (x) { tick.checked = !on; fail(x); } finally { tick.disabled = false; }
  }
});
document.addEventListener('input', e => { const f = e.target.closest('#logForm'); if (f) f.classList.add('editing'); });
document.addEventListener('submit', async e => {
  const f = e.target, btn = f.querySelector('button:not([type="button"])');
  if (!['capForm', 'jotForm', 'logForm', 'evForm'].includes(f.id)) return;
  e.preventDefault(); if (btn) btn.disabled = true;
  try {
    if (f.id === 'capForm' || f.id === 'jotForm') {
      const el = f.id === 'capForm' ? $('cap') : f.elements.note, text = el.value.trim(); if (!text) return;
      await hub.need(['notes']);
      await hub.add('notes', { id: newId('n'), date: todayIso(), topic: '', note: text });
      el.value = ''; drawNav(); toast('In the Inbox');
    } else if (f.id === 'logForm') { await saveLog(f); if (route() === 'today' || route() === 'fitness') draw(); }
    else if (f.id === 'evForm') {
      const p = readEventForm(f); if (!p.title || !p.date) return;
      await hub.need(['plan']); await hub.add('plan', p); f.reset(); drawNav(); toast('Added to the Calendar');
      if (route() === 'add') draw();
    }
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
