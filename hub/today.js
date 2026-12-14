/* Life Hub: the front page (Today) and the phone quick-add page (#add). */
'use strict';

const TAG_CLASS = { Event: 'ev', Away: 'away', Pay: 'pay', Birthday: 'bday', Fitness: 'fit', Work: 'work', Home: 'home', Social: 'soc', Sport: 'sport', Other: 'oth', Routine: 'fit' };
const tagOf = p => hasStar(p.type) ? 'Event' : plainType(p.type) === 'Travel' ? 'Away' : (p.category || 'Other');
const tagHtml = t => `<span class="tag t-${TAG_CLASS[t] || 'oth'}">${esc(t)}</span>`;
const longDate = d => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
const awayWord = n => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days';

/* Birthdays and paydays on one day, as plain entries for the day lists. */
function extrasOn(d) {
  const out = [];
  (hub.rows.people || []).forEach(p => { const b = nextBday(p, d); if (b && b.date === d) out.push({ label: p.name + ' birthday' + (b.turning ? ' (' + b.turning + ')' : ''), tag: 'Birthday' }); });
  if (paydays(d, 0).length) out.push({ label: 'Pay day', tag: 'Pay' });
  return out;
}

/* ---------- the event form (used by phone quick-add, Notes → Calendar, and the Calendar later) ---------- */
function eventFormHtml(p = {}, id = 'evForm') {
  return `<form id="${id}" class="form" data-form="event">
    <label>What<input name="title" required value="${esc(p.title || '')}" autocomplete="off"></label>
    <div class="two"><label>From<input type="date" name="date" required value="${esc(p.date || todayIso())}"></label>
    <label>To (optional)<input type="date" name="end" value="${esc(p.end_date || '')}"></label></div>
    <div class="two"><label>Time (optional)<input name="time" value="${esc(showTime(p.time) || '')}" placeholder="7pm" autocomplete="off"></label>
    <label>Category<select name="cat">${CATS.map(c => `<option${c === (p.category || 'Other') ? ' selected' : ''}>${c}</option>`).join('')}</select></label></div>
    <label class="check"><input type="checkbox" name="star"${hasStar(p.type) ? ' checked' : ''}> Event ★</label>
    <label>Notes<input name="notes" value="${esc(p.notes || '')}" autocomplete="off"></label>
    <div class="actions"><button class="btn">Save</button>${p._cancel ? '<button type="button" class="btn ghost" data-act="evCancel">Cancel</button>' : ''}</div>
  </form>`;
}
function readEventForm(f) {
  const v = n => f.elements[n].value.trim(), date = v('date'), end = v('end');
  return { id: newId('e'), title: v('title'), date, end_date: end && end > date ? end : null, time: normTime(v('time')), category: v('cat'),
    type: withStar('', f.elements.star.checked), notes: v('notes'), done: false, countdown: false };
}

/* ---------- the daily record (Today and phone) ---------- */
function logFormHtml() {
  const t = todayIso(), r = (hub.rows.log || []).find(x => x.date === t) || {}, pg = pagesOn(t);
  const num = (n, k, mode) => `<label>${n}<input name="${k}" inputmode="${mode}" value="${r[k] == null ? '' : esc(r[k])}" autocomplete="off"></label>`;
  return `<form id="logForm" class="form">
    <div class="sub">Mood</div>
    <div class="moods">${MOODS.map(([k, n, bg]) => `<button type="button" class="mood" data-mood="${k}" aria-pressed="${r.mood === k}" style="background:${bg}">${n}</button>`).join('')}</div>
    <div class="three">${num('Steps', 'steps', 'numeric')}${num('Km', 'km', 'decimal')}${num('Act mins', 'active_mins', 'numeric')}</div>
    <label>One line about today<input name="note" value="${esc(r.note || '')}" autocomplete="off"></label>
    <div class="sub">Pages read: <b>${pg == null ? '–' : nf0(pg)}</b>${r.pages == null && pg != null ? ' · from The Library' : ''}</div>
    <div class="actions"><button class="btn">Save</button></div>
  </form>`;
}
async function saveLog(f) {
  const t = todayIso(), r = (hub.rows.log || []).find(x => x.date === t);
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
  const left = dim - day + (todayDone ? 0 : 1), need = goal && left > 0 ? Math.ceil((goal * (n + left) - total) / left) : null;
  const pct = goal && avg != null ? Math.round(avg / goal * 100) : null, up = pct != null && pct >= 100;
  const hint = !goal ? 'No goal set' : avg == null ? 'Nothing logged yet' : need != null && need > goal ? `${nf0(need)} a day for the rest of the month reaches goal` : 'On goal';
  return `<div class="stat" data-stat="${k}"><div class="sline"><span class="sname">${label}</span><span class="spct">${pct == null ? '–' : pct + '%'}</span></div>
    <div class="sfig">${avg == null ? '–' : nf0(avg)} a day${goal ? ' · goal ' + nf0(goal) : ''}</div>
    <div class="bar"><i style="width:${Math.min(100, pct || 0)}%;background:${up ? '#4f9a62' : '#8b78d6'}"></i></div>
    <div class="sub">${esc(hint)}</div></div>`;
}

/* ---------- Today ---------- */
views.today = {
  tables: ['plan', 'log', 'goals', 'people', 'settings', 'notes'], feed: true,
  draw(main) {
    const t = todayIso();
    const today = planOn(t).map(p => `<div class="row${p.done ? ' done' : ''}"><input type="checkbox" data-done="${p.row_id}" aria-label="Done: ${esc(p.title)}"${p.done ? ' checked' : ''}>
      <span class="when">${esc(isMulti(p) ? 'All day' : showTime(p.time) || 'Any time')}</span><span class="grow">${hasStar(p.type) ? '★ ' : ''}${esc(p.title)}${p.notes ? `<span class="muted"> · ${esc(p.notes)}</span>` : ''}</span>${tagHtml(tagOf(p))}</div>`)
      .concat(extrasOn(t).map(x => `<div class="row"><span class="tickgap"></span><span class="when">All day</span><span class="grow">${esc(x.label)}</span>${tagHtml(x.tag)}</div>`));
    const six = [1, 2, 3, 4, 5, 6].map(i => { const d = addDays(t, i), items = planOn(d).map(p => (hasStar(p.type) ? '★ ' : '') + p.title + (p.time && !isMulti(p) ? ', ' + showTime(p.time) : '')).concat(extrasOn(d).map(x => x.label));
      return `<div class="day${[0, 6].includes(fromIso(d).getDay()) ? ' wkend' : ''}"><div class="dname">${esc(fmt(d, { weekday: 'short', day: 'numeric' }))}</div>${items.map(x => `<div class="ditem">${esc(x)}</div>`).join('')}</div>`; });
    const end = addDays(t, 120), seen = new Set(), up = [];
    (hub.rows.plan || []).filter(p => p.date && p.date > t && p.date <= end && (hasStar(p.type) || isMulti(p) || p.countdown || plainType(p.type) === 'Travel'))
      .forEach(p => { if (!seen.has(p.id)) { seen.add(p.id); up.push({ date: p.date, label: p.title, note: p.notes || '', tag: tagOf(p) }); } });
    paydays(addDays(t, 1), 44).forEach(d => up.push({ date: d, label: 'Pay day', note: '', tag: 'Pay' }));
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
  tables: ['plan', 'log', 'settings', 'notes'], feed: true,
  draw(main) {
    const t = todayIso(), tile = (k, sec, label) => `<button type="button" class="tile${add.mode === k ? ' on' : ''}" data-mode="${k}"><span class="tsec">${sec}</span><span class="tlab">${label}</span></button>`;
    const form = add.mode === 'event' ? eventFormHtml({}, 'evForm') : add.mode === 'log' ? logFormHtml()
      : `<form id="jotForm" class="form"><label>Note<textarea name="note" rows="5" required></textarea></label><div class="actions"><button class="btn">Save</button></div></form>`;
    main.innerHTML = `<header class="phead"><div><div class="pdate">${esc(longDate(t))}</div>${wxSlot(16)}</div><a href="#today" class="open">Open hub ↗</a></header>
      <div class="tiles"><button type="button" class="tile wide${add.mode === 'jot' ? ' on' : ''}" data-mode="jot"><span class="tlab">Jot a note</span></button>
        ${tile('event', 'Calendar', 'Event')}${tile('log', 'Today', 'Day log')}</div>
      <section class="sec pform"><h2>${add.mode === 'event' ? 'New event' : add.mode === 'log' ? 'Day log' : 'Jot a note'}</h2>${form}</section>`;
  }
};

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const mood = e.target.closest('.mood');
  if (mood) { mood.closest('form').querySelectorAll('.mood').forEach(b => b.setAttribute('aria-pressed', String(b === mood && b.getAttribute('aria-pressed') !== 'true'))); mood.closest('form').classList.add('editing'); return; }
  const tile = e.target.closest('[data-mode]');
  if (tile) { add.mode = tile.dataset.mode; draw(); return; }
  const tick = e.target.closest('[data-done]');
  if (tick) {
    const p = (hub.rows.plan || []).find(x => String(x.row_id) === tick.dataset.done); if (!p) return;
    const on = tick.checked; tick.disabled = true;
    try { await hub.patch('plan', p, { done: on }); tick.closest('.row').classList.toggle('done', on); drawNav(); }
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
    } else if (f.id === 'logForm') { await saveLog(f); if (route() === 'today') draw(); }
    else if (f.id === 'evForm') {
      const p = readEventForm(f); if (!p.title || !p.date) return;
      await hub.need(['plan']); await hub.add('plan', p); f.reset(); drawNav(); toast('Added to the Calendar');
    }
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
