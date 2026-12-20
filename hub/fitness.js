/* Life Hub: Fitness. This month (log a day, month so far, day-by-day chart, workouts, mood), History (2020 on) and Activities
   (workouts from The Brain's workout tables, walking routes, other activities, to try).
   Days come from the Log; days before the Log come from fitness_history (read-only). Where both have a day, the Log wins.
   Pages from The Library are shown where none were typed, never written. */
'use strict';

const FM = { steps: ['Steps', 0], km: ['Km', 1], active_mins: ['Active mins', 0], pages: ['Pages', 0] };
const AT_GOAL = '#2f5fb3', UNDER = '#a898e0', NO_GOAL = '#c3cad8';   // blue/lavender pair validated (dataviz validator, light surface); grey = no goal that month
const fitUi = { tab: 'month', day: null, metric: 'steps', year: null, hmetric: 'steps', route: null, routeAdding: false, routeEditing: null, actAdding: false };
const fnum = (v, k) => v == null ? '–' : Number(v).toLocaleString('en-AU', { minimumFractionDigits: FM[k] ? FM[k][1] : 0, maximumFractionDigits: FM[k] ? FM[k][1] : 0 });
let _hist = null, _histRows = null;
function histMap() { if (_histRows !== hub.rows.fitness_history) { _histRows = hub.rows.fitness_history; _hist = new Map((_histRows || []).map(r => [String(r.date).slice(0, 10), r])); } return _hist; }
let _logMap = new Map();
function dayVal(d, k) {
  const r = _logMap.get(d);
  if (k === 'pages') { const p = r && r.pages != null ? Number(r.pages) : hub.feed && hub.feed.get(d); if (p != null) return p; }
  else if (r && r[k] != null) return Number(r[k]);
  const h = histMap().get(d); return h && h[k] != null ? Number(h[k]) : null;
}
const goalFor = (y, m, k) => { const g = (hub.rows.goals || []).find(x => Number(x.year) === y && Number(x.month) === m) || (hub.rows.goals || []).find(x => Number(x.year) === y && (x.month == null || x.month === '')); return g && g[k] != null && g[k] !== '' ? Number(g[k]) : null; };
const dim = (y, m) => new Date(y, m, 0).getDate();
function monthAvg(y, m, k, upTo) {
  let s = 0, n = 0; const last = upTo || dim(y, m);
  for (let d = 1; d <= last; d++) { const v = dayVal(`${y}-${pad(m)}-${pad(d)}`, k); if (v != null) { s += v; n++; } }
  return n ? { avg: s / n, n, total: s } : null;
}
function firstYear(k) { let y = null; histMap().forEach((r, d) => { if (r[k] != null && (!y || d < y)) y = d; }); (hub.rows.log || []).forEach(r => { if (r[k] != null && (!y || r.date < y)) y = r.date; }); return y ? Number(y.slice(0, 4)) : Number(todayIso().slice(0, 4)); }

/* ---------- charts (plain SVG; bars anchored to the baseline with 4px rounded tops; native tooltips) ---------- */
function barChart(vals, o) {
  const W = 760, H = 220, L = 44, R = 8, T = 12, B = 26, n = vals.length, max = Math.max(1, ...vals.map(v => v.v || 0), ...vals.map(v => v.goal || 0)) * 1.08;
  const bw = (W - L - R) / n, y = v => T + (H - T - B) * (1 - v / max), step = [1, 2, 2.5, 5].map(s => s * Math.pow(10, Math.floor(Math.log10(max / 4)))).find(s => max / s <= 5) || max / 4;
  let g = '';
  for (let v = 0; v <= max; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#edf0f5"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6b7385">${fnum(v, o.k === 'km' ? 'km' : 'steps')}</text>`;
  vals.forEach((d, i) => {
    const x = L + i * bw;
    if (d.shade) g += `<rect x="${x}" y="${T}" width="${bw}" height="${H - T - B}" fill="#f3f1fa"/>`;
    if (d.v != null && d.v > 0) { const h = Math.max(2, H - B - y(d.v)), w = Math.max(2, bw - 2), r = Math.min(4, w / 2, h);
      const x0 = x + 1, y0 = H - B - h;
      g += `<path d="M${x0},${H - B}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + w - r}Q${x0 + w},${y0} ${x0 + w},${y0 + r}V${H - B}Z" fill="${!d.goal ? NO_GOAL : d.v >= d.goal ? AT_GOAL : UNDER}"><title>${esc(d.tip)}</title></path>`; }
    else g += `<rect x="${x}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"><title>${esc(d.tip)}</title></rect>`;
    if (d.goal && o.goalEach) g += `<line x1="${x + 1}" x2="${x + bw - 1}" y1="${y(d.goal)}" y2="${y(d.goal)}" stroke="#1b2233" stroke-width="2"/>`;
    if (d.label != null) g += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#4c566b">${esc(d.label)}</text>`;
  });
  if (o.goal) g += `<line x1="${L}" x2="${W - R}" y1="${y(o.goal)}" y2="${y(o.goal)}" stroke="#1b2233" stroke-width="2" stroke-dasharray="6 4"/><text x="${W - R}" y="${y(o.goal) - 5}" text-anchor="end" font-size="11" fill="#1b2233">Goal ${fnum(o.goal, o.k)}</text>`;
  g += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#c7cedb"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}</svg>
    <div class="legend sub"><span><i style="background:${AT_GOAL}"></i>at or over the goal</span><span><i style="background:${UNDER}"></i>under</span>${vals.some(v => v.v && !v.goal) ? `<span><i style="background:${NO_GOAL}"></i>no goal set</span>` : ''}${o.shadeLabel ? `<span><i style="background:#f3f1fa;border:1px solid #e3e7ee"></i>${o.shadeLabel}</span>` : ''}</div>`;
}
const metricSegs = (cur, attr) => `<div class="segs small" role="group" aria-label="Measure">${Object.entries(FM).map(([k, [n]]) => `<button type="button" class="seg${cur === k ? ' on' : ''}" aria-pressed="${cur === k}" ${attr}="${k}">${n}</button>`).join('')}</div>`;
const tableView = (head, rows) => `<details class="tview"><summary class="sub">Table view</summary><table class="tbl"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;

/* ---------- This month ---------- */
function sessionLen(s) { if (!s.started_at || !s.finished_at) return ''; const m = Math.round((new Date(s.finished_at) - new Date(s.started_at)) / 60000); return m > 0 ? (m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm') : ''; }
const routineName = id => ((hub.rows.workout_routines || []).find(r => r.id === id) || {}).name || 'Workout';
function monthHtml() {
  const t = todayIso(), [y, m] = t.split('-').map(Number), today = Number(t.slice(8)), day = fitUi.day || t, k = fitUi.metric, ym = t.slice(0, 7);
  const strip = [6, 5, 4, 3, 2, 1, 0].map(i => { const d = addDays(t, -i), r = (hub.rows.log || []).find(x => x.date === d), done = !!(r && (r.steps != null || r.mood));
    return `<button type="button" class="dbtn${d === day ? ' on' : ''}" data-fday="${d}" aria-pressed="${d === day}"><b>${i === 0 ? 'Today' : esc(fmt(d, { weekday: 'short' }))}</b><span>${esc(fmt(d, { day: 'numeric', month: 'short' }))}</span><span class="${done ? 'ok' : 'notyet'}">${done ? '✓ logged' : 'not yet'}</span></button>`; }).join('');
  const logged = (hub.rows.log || []).filter(r => r.date.startsWith(ym) && r.steps != null).length;
  const goal = goalFor(y, m, k), vals = [];
  for (let d = 1; d <= dim(y, m); d++) { const ds = `${ym}-${pad(d)}`, v = d <= today ? dayVal(ds, k) : null, wd = fromIso(ds).getDay();
    vals.push({ v, goal, shade: wd === 0 || wd === 6, label: d === 1 || d % 5 === 0 ? d : null, tip: fmt(ds, { weekday: 'short', day: 'numeric', month: 'short' }) + ': ' + (v == null ? 'not logged' : fnum(v, k) + ' ' + FM[k][0].toLowerCase()) }); }
  const sess = (hub.rows.workout_sessions || []).filter(s => String(s.date).startsWith(ym)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const mins = sess.reduce((s, x) => s + (x.started_at && x.finished_at ? Math.max(0, Math.round((new Date(x.finished_at) - new Date(x.started_at)) / 60000)) : 0), 0);
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, cells = [];
  for (let i = 0; i < first; i++) cells.push('<span></span>');
  for (let d = 1; d <= dim(y, m); d++) { const ds = `${ym}-${pad(d)}`, r = (hub.rows.log || []).find(x => x.date === ds), md = r && MOODS.find(x => x[0] === r.mood);
    cells.push(`<span class="mcell" style="background:${md ? md[2] : d <= today ? '#f5f7fb' : 'transparent'}" title="${esc(fmt(ds, { day: 'numeric', month: 'short' }) + (md ? ': ' + md[1] : ''))}">${d}</span>`); }
  return `<div class="pair"><section class="sec" aria-label="Log a day"><div class="h2line"><h2>Log a day</h2><span class="sub">Same record as Today</span></div>
      <div class="dstrip">${strip}</div><div class="sub logging">Logging ${esc(day === t ? 'today' : fmt(day, { weekday: 'long', day: 'numeric', month: 'short' }))}</div>${logFormHtml(day)}</section>
    <section class="sec" aria-label="Month so far"><div class="h2line"><h2>${esc(fmt(t, { month: 'long' }))} so far</h2><span class="sub">${logged} of ${dim(y, m)} days logged</span></div>
      ${monthStat('steps', 'Steps', t)}${monthStat('km', 'Km', t)}${monthStat('active_mins', 'Active minutes', t)}${monthStat('pages', 'Pages', t)}</section></div>
    <section class="sec" aria-label="By day"><div class="h2line"><h2>${esc(fmt(t, { month: 'long' }))} by day</h2>${metricSegs(k, 'data-fmetric')}</div>
      ${barChart(vals, { k, goal, label: FM[k][0] + ' by day this month', shadeLabel: 'weekend' })}
      ${tableView(['Day', FM[k][0]], vals.filter(v => v.v != null).map((v, i) => [v.tip.split(':')[0], fnum(v.v, k)]))}</section>
    <div class="pair"><section class="sec" aria-label="Workouts this month"><div class="h2line"><h2>Workouts this month</h2><span class="sub">${sess.length} session${sess.length === 1 ? '' : 's'}${mins ? ' · ' + (mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm') : ''}</span></div>
      ${sess.map(s => `<div class="row"><span class="cdate">${esc(fmt(String(s.date).slice(0, 10), { weekday: 'short', day: 'numeric' }))}</span><span class="grow">${esc(routineName(s.routine_id))}</span><span class="sub">${esc(sessionLen(s))}</span><span class="sub">${esc(s.feel || '')}</span></div>`).join('') || '<p class="muted">None yet this month.</p>'}
      <button type="button" class="linkbtn" data-ftab="acts">All workouts, routes and activities →</button></section>
    <section class="sec" aria-label="Mood this month"><div class="h2line"><h2>Mood this month</h2><span class="sub">One square a day</span></div>
      <div class="mgrid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(w => `<span class="sub">${w}</span>`).join('')}${cells.join('')}</div>
      <div class="legend sub">${MOODS.map(([, n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div></section></div>`;
}

/* ---------- History ---------- */
function historyHtml() {
  const t = todayIso(), ty = Number(t.slice(0, 4)), k = fitUi.hmetric, y0 = firstYear(k), years = [];
  for (let y = y0; y <= ty; y++) { let s = 0, n = 0; for (let m = 1; m <= 12; m++) { const a = monthAvg(y, m, k, y === ty && m === Number(t.slice(5, 7)) ? Number(t.slice(8)) : 0); if (a) { s += a.total; n += a.n; } } years.push({ y, avg: n ? s / n : null }); }
  const py = fitUi.year && fitUi.year >= y0 && fitUi.year <= ty ? fitUi.year : ty;
  const months = MONTHS.map((mn, i) => { const a = monthAvg(py, i + 1, k), g = goalFor(py, i + 1, k); return { v: a ? a.avg : null, goal: g, label: mn.slice(0, 3), tip: mn + ' ' + py + ': ' + (a ? fnum(a.avg, k) + ' a day' : 'no data') + (g ? ' · goal ' + fnum(g, k) : '') }; });
  const rowsT = MONTHS.map((mn, i) => { const m = i + 1, out = [mn.slice(0, 3)]; const st = monthAvg(py, m, 'steps');
    out.push(st ? String(st.n) : '–'); ['steps', 'km', 'active_mins', 'pages'].forEach(x => { const a = monthAvg(py, m, x); out.push(a ? fnum(a.avg, x) : '–'); });
    let good = 0; for (let d = 1; d <= dim(py, m); d++) { const r = (hub.rows.log || []).find(z => z.date === `${py}-${pad(m)}-${pad(d)}`); if (r && r.mood === 'G') good++; } out.push(good ? String(good) : '–'); return out; });
  return `<div class="h2line"><span class="sub">Each measure starts where its data starts.</span>${metricSegs(k, 'data-fhmetric')}</div>
    <section class="sec" aria-label="Pick a year"><h2>Pick a year · ${esc(FM[k][0].toLowerCase())} a day</h2><div class="years">${years.map(x => `<button type="button" class="ybtn${x.y === py ? ' on' : ''}" data-fyear="${x.y}" aria-pressed="${x.y === py}"><b>${x.y}</b><span>${x.avg == null ? '–' : fnum(x.avg, k)}</span></button>`).join('')}</div></section>
    <section class="sec" aria-label="${py} by month"><h2>${py} by month · against that month’s goal</h2>${barChart(months, { k, goalEach: true, label: FM[k][0] + ' a day by month, ' + py })}</section>
    <section class="sec" aria-label="${py} month by month"><h2>${py} month by month</h2><div class="scrollx"><table class="tbl"><thead><tr><th>Month</th><th>Days</th><th>Steps</th><th>Km</th><th>Act mins</th><th>Pages</th><th>Good days</th></tr></thead>
      <tbody>${rowsT.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    <section class="sec" aria-label="Bests and streaks"><h2>Bests and streaks</h2>${bestsHtml()}</section>`;
}
function bestsHtml() {
  const days = new Map(); histMap().forEach((r, d) => days.set(d, true)); (hub.rows.log || []).forEach(r => days.set(r.date, true));
  const all = [...days.keys()].sort(); let bs = null, bk = null, run = 0, best = 0, bestEnd = null, prev = null;
  all.forEach(d => { const s = dayVal(d, 'steps'), km = dayVal(d, 'km');
    if (s != null && (!bs || s > bs.v)) bs = { v: s, d }; if (km != null && (!bk || km > bk.v)) bk = { v: km, d };
    if (s != null && s >= 10000 && prev && dayDiff(prev, d) === 1 && run > 0) run++; else run = s != null && s >= 10000 ? 1 : 0;
    if (run > best) { best = run; bestEnd = d; } prev = d; });
  let bm = null; const ty = Number(todayIso().slice(0, 4));
  for (let y = firstYear('steps'); y <= ty; y++) for (let m = 1; m <= 12; m++) { const a = monthAvg(y, m, 'steps'); if (a && a.n >= 20 && (!bm || a.avg > bm.v)) bm = { v: a.avg, y, m }; }
  let cur = 0; for (let d = todayIso(); ; d = addDays(d, -1)) { const s = dayVal(d, 'steps'); if (s == null) { if (d === todayIso()) continue; break; } cur++; }
  const line = (k, v, w) => `<div class="row"><span class="grow">${k}</span><b>${v}</b><span class="sub when2">${w}</span></div>`;
  return line('Most steps in a day', bs ? fnum(bs.v, 'steps') : '–', bs ? fmt(bs.d, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
    + line('Furthest in a day', bk ? fnum(bk.v, 'km') + ' km' : '–', bk ? fmt(bk.d, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
    + line('Best month', bm ? fnum(bm.v, 'steps') + ' steps a day' : '–', bm ? MONTHS[bm.m - 1] + ' ' + bm.y : '')
    + line('Longest run of 10,000+ step days', best ? best + (best === 1 ? ' day' : ' days') : '–', bestEnd ? 'to ' + fmt(bestEnd, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
    + line('Days logged in a row', cur ? cur + (cur === 1 ? ' day' : ' days') : '–', 'up to today');
}

/* ---------- Activities ---------- */
function actsHtml() {
  const t = todayIso(), sess = (hub.rows.workout_sessions || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const routines = (hub.rows.workout_routines || []).map(r => { const last = sess.find(s => s.routine_id === r.id); return `<div class="row"><span class="grow">${esc(r.name)}<span class="muted"> · ${String(r.items || '').split(',').filter(Boolean).length} exercises${r.ladder ? ' · ' + esc(r.ladder) : ''}</span></span><span class="sub">${last ? esc(agoWord(dayDiff(String(last.date).slice(0, 10), t))) : 'not yet'}</span></div>`; }).join('');
  const routes = (hub.rows.routes || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(r => { const open = fitUi.route === r.row_id;
    return `<div class="brow${open ? ' open' : ''}"><button type="button" class="row as-btn" data-froute="${r.row_id}" aria-expanded="${open}"><span class="grow">${esc(r.name)}</span><span class="sub">${r.steps != null ? fnum(r.steps, 'steps') + ' steps' : ''}</span></button>
      ${open ? (fitUi.routeEditing === r.row_id ? `<div class="bcard">${routeForm(r)}</div>` : `<div class="bcard"><dl class="facts">${[['Steps', r.steps != null ? fnum(r.steps, 'steps') : ''], ['About', r.km != null ? fnum(r.km, 'km') + ' km' : ''], ['Last walked', r.last_walked ? fmt(r.last_walked, { day: 'numeric', month: 'short', year: 'numeric' }) : ''], ['Note', r.note]].filter(f => f[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <div class="actions wrap"><button type="button" class="chip" data-fact="walked" data-row="${r.row_id}">Walked it today</button><button type="button" class="linkbtn" data-fact="routeedit" data-row="${r.row_id}">Edit</button></div></div>`) : ''}</div>`; }).join('');
  const done = (hub.rows.activities || []).filter(a => a.status !== 'try'), groups = {};
  done.forEach(a => { const g = groups[a.activity] = groups[a.activity] || { n: 0, last: '', mins: 0 }; g.n++; g.mins += Number(a.minutes) || 0; if (String(a.date || '') > g.last) g.last = String(a.date || ''); });
  const tries = (hub.rows.activities || []).filter(a => a.status === 'try');
  return `<div class="pair"><section class="sec" aria-label="Workouts"><div class="h2line"><h2>Workouts</h2><a class="linkbtn" href="./index.html">Start a workout in The Brain ↗</a></div>${routines || '<p class="muted">No routines yet. The Brain sets them up the first time Workouts opens.</p>'}
      <h2 class="mt">Recent sessions</h2>${sess.slice(0, 6).map(s => `<div class="row"><span class="cdate">${esc(fmt(String(s.date).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="grow">${esc(routineName(s.routine_id))}</span><span class="sub">${esc(sessionLen(s))}</span><span class="sub">${esc(s.feel || '')}</span></div>`).join('') || '<p class="muted">None yet.</p>'}</section>
    <section class="sec" aria-label="Walking routes"><div class="h2line"><h2>Walking routes</h2><button type="button" class="linkbtn" data-fact="routeadd">+ Add a route</button></div>
      ${fitUi.routeAdding ? routeForm({}) : ''}${routes || '<p class="muted">No routes yet.</p>'}</section></div>
    <div class="pair"><section class="sec" aria-label="Other activities"><div class="h2line"><h2>Other activities</h2><button type="button" class="linkbtn" data-fact="actadd">+ Log an activity</button></div>
      ${fitUi.actAdding ? `<form id="actForm" class="form"><div class="two"><label>Activity<input name="activity" required list="actList" autocomplete="off"></label><label>Date<input type="date" name="date" required value="${t}"></label></div>
        <datalist id="actList">${Object.keys(groups).sort().map(a => `<option value="${esc(a)}">`).join('')}</datalist>
        <div class="two"><label>Minutes (optional)<input name="minutes" inputmode="numeric" autocomplete="off"></label><label>Note (optional)<input name="note" autocomplete="off"></label></div>
        <div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" data-fact="actcancel">Cancel</button></div></form>` : ''}
      ${Object.entries(groups).sort((a, b) => b[1].last.localeCompare(a[1].last)).map(([a, g]) => `<div class="row"><span class="grow">${esc(a)}</span><span class="sub">${g.n} time${g.n === 1 ? '' : 's'}${g.mins ? ' · ' + g.mins + ' mins' : ''}</span><span class="sub when2">${g.last ? esc(agoWord(dayDiff(g.last, t))) : ''}</span></div>`).join('') || '<p class="muted">Nothing logged yet.</p>'}</section>
    <section class="sec" aria-label="To try"><div class="h2line"><h2>To try</h2><span class="sub">${tries.length}</span></div>
      <form id="tryForm" class="jot"><input name="t" placeholder="Something to try" aria-label="Something to try" autocomplete="off"><button class="btn">Add</button></form>
      ${tries.map(a => `<div class="row"><span class="grow">${esc(a.activity)}${a.note ? `<span class="muted"> · ${esc(a.note)}</span>` : ''}</span><button type="button" class="chip" data-fact="tried" data-row="${a.row_id}">Done it</button><button type="button" class="linkbtn" data-fact="trydel" data-row="${a.row_id}" aria-label="Remove ${esc(a.activity)}">×</button></div>`).join('')}</section></div>`;
}
const routeForm = r => `<form id="routeForm" class="form"${r.row_id ? ` data-row="${r.row_id}"` : ''}><label>Name<input name="name" required value="${esc(r.name || '')}" autocomplete="off"></label>
  <div class="two"><label>Steps (optional)<input name="steps" inputmode="numeric" value="${r.steps == null ? '' : esc(r.steps)}" autocomplete="off"></label><label>Km (optional)<input name="km" inputmode="decimal" value="${r.km == null ? '' : esc(r.km)}" autocomplete="off"></label></div>
  <label>Note (optional)<input name="note" value="${esc(r.note || '')}" autocomplete="off"></label>
  <div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" data-fact="routecancel">Cancel</button>${r.row_id ? `<button type="button" class="linkbtn danger" data-fact="routedel" data-row="${r.row_id}">Delete</button>` : ''}</div></form>`;

views.fitness = {
  tables: ['log', 'goals', 'settings', 'fitness_history', 'workout_sessions', 'workout_routines', 'routes', 'activities'], feed: true,
  draw(main) {
    _logMap = new Map((hub.rows.log || []).map(r => [r.date, r]));
    const tab = (k, label) => `<button type="button" role="tab" class="seg${fitUi.tab === k ? ' on' : ''}" aria-selected="${fitUi.tab === k}" data-ftab="${k}">${label}</button>`;
    main.innerHTML = `<header class="head"><h1>Fitness</h1><div role="tablist" aria-label="View" class="segs">${tab('month', 'This month')}${tab('history', 'History')}${tab('acts', 'Activities')}</div></header>
      ${fitUi.tab === 'history' ? historyHtml() : fitUi.tab === 'acts' ? actsHtml() : monthHtml()}`;
  }
};

const findIn = (t, id) => (hub.rows[t] || []).find(x => String(x.row_id) === String(id));
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-ftab],[data-fday],[data-fmetric],[data-fhmetric],[data-fyear],[data-froute],[data-fact]'); if (!el) return;
  try {
    if (el.dataset.ftab) { fitUi.tab = el.dataset.ftab; draw(); window.scrollTo(0, 0); }
    else if (el.dataset.fday) { fitUi.day = el.dataset.fday === todayIso() ? null : el.dataset.fday; draw(); }
    else if (el.dataset.fmetric) { fitUi.metric = el.dataset.fmetric; draw(); }
    else if (el.dataset.fhmetric) { fitUi.hmetric = el.dataset.fhmetric; draw(); }
    else if (el.dataset.fyear) { fitUi.year = Number(el.dataset.fyear); draw(); }
    else if (el.dataset.froute) { const id = Number(el.dataset.froute); fitUi.route = fitUi.route === id ? null : id; fitUi.routeEditing = null; draw(); }
    else {
      const a = el.dataset.fact;
      if (a === 'routeadd') { fitUi.routeAdding = !fitUi.routeAdding; draw(); }
      else if (a === 'routecancel') { fitUi.routeAdding = false; fitUi.routeEditing = null; draw(); }
      else if (a === 'routeedit') { fitUi.routeEditing = Number(el.dataset.row); draw(); }
      else if (a === 'routedel') { const r = findIn('routes', el.dataset.row); if (r && confirm('Delete ' + r.name + '?')) { await hub.del('routes', r); fitUi.route = fitUi.routeEditing = null; draw(); } }
      else if (a === 'walked') {
        const r = findIn('routes', el.dataset.row); if (!r) return; const t = todayIso(), log = (hub.rows.log || []).find(x => x.date === t);
        const ch = { steps: (log && log.steps != null ? Number(log.steps) : 0) + (Number(r.steps) || 0) };
        if (r.km != null) ch.km = Math.round(((log && log.km != null ? Number(log.km) : 0) + Number(r.km)) * 100) / 100;
        if (r.steps != null || r.km != null) { if (log) await hub.patch('log', log, ch); else await hub.add('log', { date: t, ...ch }); }
        await hub.patch('routes', r, { last_walked: t }); draw(); toast(r.steps != null ? 'Added ' + fnum(r.steps, 'steps') + ' steps to today' : 'Walked it today');
      }
      else if (a === 'actadd') { fitUi.actAdding = !fitUi.actAdding; draw(); }
      else if (a === 'actcancel') { fitUi.actAdding = false; draw(); }
      else if (a === 'tried') { const x = findIn('activities', el.dataset.row); if (x) { await hub.patch('activities', x, { status: 'done', date: todayIso() }); draw(); } }
      else if (a === 'trydel') { const x = findIn('activities', el.dataset.row); if (x) { await hub.del('activities', x); draw(); } }
    }
  } catch (x) { fail(x); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!['routeForm', 'actForm', 'tryForm'].includes(f.id)) return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  const n = k => { const s = (f.elements[k].value || '').replace(/,/g, '').trim(); if (!s) return null; const x = Number(s); return Number.isFinite(x) ? x : null; };
  try {
    if (f.id === 'routeForm') { const o = { name: f.elements.name.value.trim(), steps: n('steps'), km: n('km'), note: f.elements.note.value.trim() || null }; if (!o.name) return;
      const r = findIn('routes', f.dataset.row); if (r) await hub.patch('routes', r, o); else await hub.add('routes', { id: newId('r'), ...o });
      fitUi.routeAdding = false; fitUi.routeEditing = null; draw(); }
    else if (f.id === 'actForm') { const o = { id: newId('a'), status: 'done', activity: f.elements.activity.value.trim(), date: f.elements.date.value, minutes: n('minutes'), note: f.elements.note.value.trim() || null }; if (!o.activity) return;
      await hub.add('activities', o); fitUi.actAdding = false; draw(); toast('Logged'); }
    else { const v = f.elements.t.value.trim(); if (!v) return; await hub.add('activities', { id: newId('a'), status: 'try', activity: v, date: null }); draw(); }
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
