/* Life Hub: Calendar, the spine. Three views from the agreed sketch:
   Weeks (four weeks; the open week shows its items, the others show dots), Months (the next three months in lanes)
   and Year (a spiral: this year inside, next year outside). The Add panel sits on the right and also edits an item. */
'use strict';

const calUi = { view: 'weeks', ws: null, open: null, editing: null, addDate: null, panel: false, day: null };
const KC = { Event: ['#16213a', '#ffffff', '#16213a'], Away: ['#e4deff', '#3d2f7a', '#8b78d6'], Birthday: ['#fbd6e5', '#7a1f48', '#d9679b'], Pay: ['#f9dca4', '#6b4300', '#d99a2b'],
  Holiday: ['#cce3fd', '#173f73', '#5b8fe0'], Sport: ['#eeedf3', '#4c566b', '#a3a9b8'], 'Catch-up': ['#bfeee5', '#14524a', '#3aa597'], Routine: ['transparent', '#4c566b', '#c3cad8'],
  Other: ['#e9ecf3', '#2c3447', '#8d96a8'] };
const kc = k => KC[k] || KC.Other;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mondayOf = s => addDays(s, -((fromIso(s).getDay() + 6) % 7));
const dm = s => Number(s.slice(8, 10)) + ' ' + MON[Number(s.slice(5, 7)) - 1];
const isRoutine = p => plainType(p.type) === 'Routine';

/* Everything on one day, in the order the sketch shows it: holiday, pay, away, birthdays, items, routines last. */
function dayItems(d) {
  const out = [], hol = holidayOn(d);
  if (hol) out.push({ label: hol, kind: 'Holiday' });
  if (paydays(d, 0).length) out.push({ label: 'Pay day', kind: 'Pay' });
  const plan = planOn(d), away = plan.filter(p => kindOf(p) === 'Away'), rest = plan.filter(p => kindOf(p) !== 'Away');
  away.forEach(p => out.push({ label: 'Away · ' + p.title, kind: 'Away', row: p.row_id }));
  (hub.rows.people || []).forEach(p => { const b = nextBday(p, d); if (b && b.date === d) out.push({ label: p.name + (b.turning ? ' turns ' + b.turning : '’s birthday'), kind: 'Birthday' }); });
  rest.filter(p => !isRoutine(p)).concat(rest.filter(isRoutine)).forEach(p => {
    const who = peopleNames(p);
    out.push({ label: (hasStar(p.type) ? '★ ' : '') + p.title + (p.time && !isMulti(p) ? ', ' + showTime(p.time) : '') + (who ? ' · ' + who : ''), kind: isRoutine(p) ? 'Routine' : kindOf(p), row: p.row_id, done: p.done });
  });
  return out;
}

/* The chosen day in full, under its week: every item (tap to edit) and Add on this day. */
function dayPanelHtml(d) {
  const items = dayItems(d);
  return `<div class="dayp" aria-label="What's on ${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}"><div class="h2line"><h2>${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</h2>
    <span class="acts"><button type="button" class="btn" data-addon="${d}">Add on this day</button><button type="button" class="linkbtn" data-calday="${d}">Close</button></span></div>
    ${items.map(x => { const inner = `<i style="background:${kc(x.kind)[2]}"></i><span class="grow">${esc(x.label)}</span>${tagHtml(x.kind)}`;
      return x.row ? `<button type="button" class="row as-btn${x.done ? ' done' : ''}" data-calitem="${x.row}">${inner}</button>` : `<div class="row">${inner}</div>`; }).join('') || '<p class="muted">Nothing on.</p>'}</div>`;
}

function weeksHtml(t) {
  const ws = calUi.ws || mondayOf(t), open = calUi.open == null ? Math.max(0, Math.floor(dayDiff(ws, t) / 7)) : calUi.open, weeks = [];
  for (let w = 0; w < 4; w++) {
    const a = addDays(ws, w * 7), b = addDays(a, 6), isOpen = w === open, days = [];
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(a, i), items = dayItems(d), dow = fromIso(d).getDay();
      n += items.filter(x => x.kind !== 'Routine').length;
      const bg = items.some(x => x.kind === 'Holiday') ? '#e4ecfb' : dow === 0 || dow === 6 ? '#f1eefa' : '#f5f7fb';
      days.push(`<div class="cell${d === t ? ' now' : ''}${d === calUi.day ? ' sel' : ''}" style="background:${bg}" data-calday="${d}"><button type="button" class="dnum" data-addon="${d}" aria-label="Add on ${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}">${Number(d.slice(8))}${d.slice(8) === '01' || (w === 0 && i === 0) ? `<small> ${MON[Number(d.slice(5, 7)) - 1]}</small>` : ''}<span class="dow"> ${esc(fmt(d, { weekday: 'short' }))}</span></button>
        ${isOpen ? items.map(x => { const c = kc(x.kind); return x.row ? `<button type="button" class="pill${x.kind === 'Routine' ? ' rtn' : ''}${x.done ? ' done' : ''}" data-calitem="${x.row}" style="background:${c[0]};color:${c[1]}">${esc(x.label)}</button>` : `<span class="pill" style="background:${c[0]};color:${c[1]}">${esc(x.label)}</span>`; }).join('')
        : `<button type="button" class="dots" data-calday="${d}" aria-expanded="${d === calUi.day}" aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}: show what's on">${items.filter(x => x.kind !== 'Routine').map(x => `<i style="background:${kc(x.kind)[2]}"></i>`).join('')}</button>`}</div>`);
    }
    const name = a.slice(5, 7) === b.slice(5, 7) ? Number(a.slice(8)) + '–' + dm(b) : dm(a) + '–' + dm(b);
    const dp = calUi.day && calUi.day >= a && calUi.day <= b ? dayPanelHtml(calUi.day) : '';
    weeks.push(`<div class="wk${isOpen ? ' open' : ''}"><button type="button" class="wname" data-calopen="${w}" aria-expanded="${isOpen}"><b>${name}</b><span>${n} thing${n === 1 ? '' : 's'}</span></button>${days.join('')}${dp}</div>`);
  }
  return `<div class="wkhead"><span></span>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<span${i > 4 ? ' class="we"' : ''}>${d}</span>`).join('')}</div>${weeks.join('')}
    <div class="wknav"><button type="button" class="btn ghost" data-calmove="-28">‹ Earlier</button><button type="button" class="btn ghost" data-calmove="28">Later ›</button></div>`;
}

function monthsHtml(t) {
  const SPAN = 91, end = addDays(t, SPAN), pct = i => (i / SPAN * 100).toFixed(2) + '%', idx = d => dayDiff(t, d);
  const bands = []; let b0 = 0, n = 0;
  for (let i = 1; i <= SPAN; i++) {
    const d = addDays(t, i);
    if (fromIso(d).getDay() === 1 || i === SPAN) { const s = addDays(t, b0); bands.push({ left: pct(b0), width: pct(i - b0), bg: n % 2 ? '#eef1f7' : '#ffffff', label: b0 === 0 ? '' : dm(s), strong: Number(s.slice(8)) <= 7, s }); b0 = i; n++; }
  }
  const lanes = { Away: [], Events: [], Birthdays: [], 'Pay days': [], Holidays: [] }, seen = new Set();
  (hub.rows.plan || []).forEach(p => {
    if (!p.date || seen.has(p.id) || p.date > end || (p.end_date || p.date) < t) return;
    const k = kindOf(p);
    if (k === 'Away' || isMulti(p)) { seen.add(p.id); const a = p.date < t ? t : p.date, b = (p.end_date || p.date) > end ? end : (p.end_date || p.date); lanes.Away.push({ a, b, label: p.title, fill: kc('Away')[2] }); }
    else if ((k === 'Event' || k === 'Catch-up') && !isRoutine(p)) { seen.add(p.id); lanes.Events.push({ a: p.date, label: p.title, fill: kc(k)[2] }); }
  });
  (hub.rows.people || []).forEach(p => { const b = nextBday(p, t); if (b && b.days <= SPAN) lanes.Birthdays.push({ a: b.date, label: p.name + (b.turning ? ' turns ' + b.turning : ''), fill: kc('Birthday')[2] }); });
  paydays(t, SPAN).forEach(d => lanes['Pay days'].push({ a: d, label: '', fill: kc('Pay')[2] }));
  for (let i = 0; i <= SPAN; i++) { const d = addDays(t, i), h = holidayOn(d); if (h) lanes.Holidays.push({ a: d, label: h.replace(' (obs.)', ''), fill: kc('Holiday')[2], obs: /obs/.test(h) }); }
  const laneHtml = (name, items) => {
    items.sort((x, y) => x.a.localeCompare(y.a)); const lastLeft = [-99, -99];
    return `<div class="lane"><div class="lname">${name}</div><div class="ltrack"><i class="nowline"></i>${items.map(it => {
      const l = idx(it.a), w = it.b ? idx(it.b) - l + 1 : null, row = it.label && !it.obs ? (l - lastLeft[0] >= 9 ? 0 : l - lastLeft[1] >= 9 ? 1 : 2) : 2;
      if (row < 2) lastLeft[row] = l;
      return `<span class="mark${w ? ' bar' : ''}" style="left:${pct(l)};${w ? 'width:' + pct(w) : ''};background:${it.fill}" title="${esc(it.label || name)}, ${esc(dm(it.a))}"></span>${row < 2 ? `<span class="mlab" style="left:${pct(l)};top:${row ? 56 : 38}px">${esc(it.label)}</span>` : ''}`; }).join('')}</div></div>`;
  };
  return `<div class="months"><div class="mhead"><div class="lname"></div><div class="ltrack">${bands.map(b => `<span class="blab${b.strong ? ' strong' : ''}" style="left:${b.left}">${esc(b.label)}</span>`).join('')}</div></div>
    <div class="mbody"><div class="mbands">${bands.map(b => `<button type="button" data-calweek="${b.s}" aria-label="Open the week of ${esc(dm(b.s))} in Weeks" style="left:${b.left};width:${b.width};background:${b.bg}"></button>`).join('')}</div>
    ${Object.entries(lanes).map(([k, v]) => laneHtml(k, v)).join('')}</div></div>`;
}

function yearHtml(t) {
  const y = Number(t.slice(0, 4)), y0 = `${y}-01-01`, days = dayDiff(y0, `${y + 2}-01-01`), CX = 380, CY = 380, R0 = 120, GAP = 110;
  const pos = (i, off) => { const f = i / 365, a = 2 * Math.PI * (f % 1) - Math.PI / 2, r = R0 + GAP * f + (off || 0); return [CX + r * Math.cos(a), CY + r * Math.sin(a), a]; };
  const dots = [], labels = [], todayI = dayDiff(y0, t); let lastLab = -99;
  const away = (hub.rows.plan || []).filter(p => p.date && (kindOf(p) === 'Away' || isMulti(p)));
  const stars = {}; (hub.rows.plan || []).forEach(p => { if (p.date && hasStar(p.type)) (stars[p.date] = stars[p.date] || []).push(p.title); });
  const bdays = {}; (hub.rows.people || []).forEach(p => { if (!p.birthday) return; const md = p.birthday.slice(5); [y, y + 1].forEach(yy => { bdays[yy + '-' + md] = 1; }); });
  const pays = new Set(paydays(y0, days));
  for (let i = 0; i < days; i++) {
    const d = addDays(y0, i), [x, yy] = pos(i), past = d < t, dow = fromIso(d).getDay(), hol = holidayOn(d), rg = away.find(p => p.date <= d && (p.end_date || p.date) >= d);
    let fill = past ? '#d9dde6' : dow === 0 || dow === 6 ? '#b9b2d9' : '#c3cad8', r = 1.8, lab = '';
    if (pays.has(d) && !past) { fill = kc('Pay')[2]; r = 3; }
    if (rg) { fill = past ? '#cfc8ea' : kc('Away')[2]; r = 3.6; if (rg.date === d || d === y0) lab = rg.title; }
    if (bdays[d]) { fill = past ? '#bfc5d2' : kc('Birthday')[2]; r = 4.2; }
    if (hol) { fill = past ? '#bfc5d2' : kc('Holiday')[2]; r = 4.2; }
    if (stars[d]) { fill = past ? '#bfc5d2' : kc('Event')[2]; r = 4.6; lab = stars[d][0]; }
    dots.push(`<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}" fill="${fill}"/>`);
    if (lab && !past && i - lastLab >= 8 && i - todayI >= 6) { lastLab = i; const [lx, ly, a] = pos(i, 22); labels.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${Math.cos(a) > 0.2 ? 'start' : Math.cos(a) < -0.2 ? 'end' : 'middle'}" dominant-baseline="middle" font-size="12" fill="#1b2233">${esc(lab.length > 22 ? lab.slice(0, 21) + '…' : lab)}</text>`); }
  }
  const [tx, ty] = pos(dayDiff(y0, t));
  const months = MON.map((name, m) => { const a = 2 * Math.PI * (m / 12) - Math.PI / 2, am = 2 * Math.PI * ((m + 0.5) / 12) - Math.PI / 2;
    return `<line x1="${(CX + 95 * Math.cos(a)).toFixed(1)}" y1="${(CY + 95 * Math.sin(a)).toFixed(1)}" x2="${(CX + 350 * Math.cos(a)).toFixed(1)}" y2="${(CY + 350 * Math.sin(a)).toFixed(1)}" stroke="#edf0f5"/><text x="${(CX + 362 * Math.cos(am)).toFixed(1)}" y="${(CY + 362 * Math.sin(am)).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="13" font-weight="600" fill="#4c566b">${name}</text>`; }).join('');
  const jumps = []; for (let m = 0; m < 13; m++) { const d = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 + m, 1), s = iso(d); jumps.push(`<button type="button" class="chip" data-calweek="${s < t ? t : s}">${MON[d.getMonth()]}${d.getMonth() === 0 || m === 0 ? ' ' + String(d.getFullYear()).slice(2) : ''}</button>`); }
  return `<div class="year"><svg viewBox="0 8 760 740" role="img" aria-label="Spiral year: ${y} inside, ${y + 1} outside">${months}${dots.join('')}<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="9" fill="none" stroke="#2f5fb3" stroke-width="2.5"/>${labels.join('')}<text x="${(tx - 14).toFixed(1)}" y="${(ty - 16).toFixed(1)}" text-anchor="end" font-size="12" fill="#1b2233">Today</text></svg>
    <div class="jumps"><span class="sub">Open in Weeks:</span>${jumps.join('')}</div></div>`;
}

function panelHtml() {
  const p = calUi.editing && (hub.rows.plan || []).find(x => x.row_id === calUi.editing);
  if (p) return `<h2>Edit</h2>${eventFormHtml({ ...p, _cancel: true }, 'calEdit')}<button type="button" class="linkbtn danger" data-caldel="${p.row_id}">Delete</button>`;
  return `<h2>New calendar item</h2>${eventFormHtml({ date: calUi.addDate || todayIso() }, 'calAdd')}`;
}

views.calendar = {
  tables: ['plan', 'people', 'settings'],
  draw(main) {
    const t = todayIso(), v = calUi.view, ws = calUi.ws || mondayOf(t);
    const jump = location.hash.split('/')[1];
    if (jump && /^\d{4}-\d{2}-\d{2}$/.test(jump)) { calUi.view = 'weeks'; calUi.ws = mondayOf(jump); calUi.open = 0; history.replaceState(null, '', '#calendar'); return this.draw(main); }
    const sub = v === 'weeks' ? 'From ' + dm(ws) : v === 'months' ? 'Next 3 months' : t.slice(0, 4) + ' inside, ' + (Number(t.slice(0, 4)) + 1) + ' outside';
    const tab = (k, l) => `<button type="button" role="tab" class="seg${v === k ? ' on' : ''}" aria-selected="${v === k}" data-calview="${k}">${l}</button>`;
    main.innerHTML = `<div class="calwrap${calUi.panel ? ' panel-open' : ''}"><div class="calmain">
      <header class="head"><div class="hgroup"><h1>Calendar</h1><span class="sub">${esc(sub)}</span>${v === 'weeks' && ws !== mondayOf(t) ? '<button type="button" class="chip" data-calmove="0">Back to this week</button>' : ''}</div>
        <div class="hgroup"><button type="button" class="btn addbtn" data-calpanel>Add</button><div role="tablist" aria-label="View" class="segs">${tab('weeks', 'Weeks')}${tab('months', 'Months')}${tab('year', 'Year')}</div></div></header>
      <div class="calview">${v === 'weeks' ? weeksHtml(t) : v === 'months' ? monthsHtml(t) : yearHtml(t)}</div></div>
      <aside class="calpanel sec" aria-label="Add">${panelHtml()}</aside></div>`;
  }
};

const calRedraw = () => { if (route() === 'calendar') draw(); };
document.addEventListener('click', async e => {
  if (route() !== 'calendar') return;
  const el = e.target.closest('[data-calview],[data-calmove],[data-calopen],[data-calitem],[data-caldel],[data-calweek],[data-addon],[data-calpanel],[data-calday],[data-act="evCancel"]'); if (!el) return;
  const d = el.dataset;
  try {
    if (d.calview) { calUi.view = d.calview; calRedraw(); }
    else if (d.calmove != null) { const n = Number(d.calmove); calUi.ws = n ? addDays(calUi.ws || mondayOf(todayIso()), n) : null; calUi.open = n ? 0 : null; calUi.day = null; calRedraw(); }
    else if (d.calday) { calUi.day = calUi.day === d.calday ? null : d.calday; calRedraw(); }
    else if (d.calopen) { calUi.open = Number(d.calopen); calRedraw(); }
    else if (d.calweek) { calUi.view = 'weeks'; calUi.ws = mondayOf(d.calweek); calUi.open = 0; calUi.day = null; calRedraw(); }
    else if (d.addon) { calUi.editing = null; calUi.addDate = d.addon; calUi.panel = true; calRedraw(); const f = $('calAdd'); if (f) f.elements.title.focus(); }
    else if (d.calitem) { calUi.editing = Number(d.calitem); calUi.panel = true; calRedraw(); }
    else if (el.hasAttribute('data-calpanel')) { calUi.panel = !calUi.panel; calUi.editing = null; calRedraw(); }
    else if (d.act === 'evCancel') { calUi.editing = null; calUi.panel = false; calRedraw(); }
    else if (d.caldel) { const p = (hub.rows.plan || []).find(x => String(x.row_id) === d.caldel); if (p && confirm('Delete “' + p.title + '”?')) { await hub.del('plan', p); calUi.editing = null; drawNav(); calRedraw(); } }
  } catch (x) { fail(x); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'calAdd' && f.id !== 'calEdit') return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'calAdd') { const p = readEventForm(f); if (!p.title || !p.date) return; await hub.add('plan', p); calUi.addDate = p.date; toast('Added'); }
    else { const was = (hub.rows.plan || []).find(x => x.row_id === calUi.editing); if (!was) return; const ch = readEventForm(f, was); if (!ch.title || !ch.date) return; await hub.patch('plan', was, ch); calUi.editing = null; toast('Saved'); }
    calUi.panel = false; drawNav(); calRedraw();
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
