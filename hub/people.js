/* Life Hub: Family & Friends. Due (birthdays coming up, who is due for contact, planned catch-ups), People and Birthdays.
   Uses the people table as The Brain keeps it: rhythm is see_every_days (7 weekly, 90 a few times a year, 0 ad hoc, empty = not set),
   last contact is last_seen, groups are comma-separated, links are "id:Relation; id:Relation" (Parent of, Child of, Partner, …). */
'use strict';

const RELBACK = { Partner: 'Partner', 'Parent of': 'Child of', 'Child of': 'Parent of', Sibling: 'Sibling', Family: 'Family', Friend: 'Friend' };
const RHYTHMS = [['', 'Not set'], ['7', 'Weekly'], ['90', 'Few times a year'], ['0', 'Ad hoc']];
const pplUi = { tab: 'due', group: 'All', open: null, editing: null, adding: false, planFor: null, links: null };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const splitGroups = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const parseLinks = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return i < 0 ? { id: x, rel: 'Family' } : { id: x.slice(0, i).trim(), rel: x.slice(i + 1).trim() || 'Family' }; });
const linkStr = ls => ls.map(l => `${l.id}:${l.rel}`).join('; ');
const everyOf = p => p.see_every_days == null || p.see_every_days === '' ? null : Number(p.see_every_days);
function rhythmOf(p) { const e = everyOf(p); return e == null ? '' : e === 0 ? 'Ad hoc' : e === 7 ? 'Weekly' : e === 90 ? 'Few times a year' : 'Every ' + e + ' days'; }
const sinceOf = p => p.last_seen ? dayDiff(p.last_seen, todayIso()) : null;
const agoWord = n => n == null ? 'not logged' : n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.round(n / 7) + ' weeks ago' : Math.round(n / 30.4) + ' months ago';
/* Every link for a person, from their own links and from anyone who links to them (turned round). */
function relationsOf(p) {
  const ppl = hub.rows.people || [], out = [];
  parseLinks(p.links).forEach(l => { const o = ppl.find(x => x.id === l.id); if (o) out.push({ p: o, rel: l.rel }); });
  ppl.forEach(o => { if (o.id === p.id) return; parseLinks(o.links).forEach(l => { if (l.id === p.id && !out.some(x => x.p.id === o.id)) out.push({ p: o, rel: RELBACK[l.rel] || l.rel }); }); });
  return out;
}
const childrenOf = p => relationsOf(p).filter(r => r.rel === 'Parent of').map(r => r.p);
const parentsOf = p => relationsOf(p).filter(r => r.rel === 'Child of').map(r => r.p);
const plannedFor = p => { const t = todayIso(); return (hub.rows.plan || []).filter(x => x.date && (x.end_date || x.date) >= t && !x.done && peopleIds(x).includes(p.id)).sort((a, b) => a.date.localeCompare(b.date)); };
const isPlanned = p => plannedFor(p).length > 0 || !!(p.next_catchup && p.next_catchup >= todayIso());
const isDue = p => { const e = everyOf(p), s = sinceOf(p); return !!p.to_see || (e > 0 && (s == null || s >= e)); };
const dueList = () => (hub.rows.people || []).filter(p => isDue(p) && !isPlanned(p)).sort((a, b) => (sinceOf(b) ?? 1e9) - (sinceOf(a) ?? 1e9) || String(a.name).localeCompare(String(b.name)));
const missingOf = p => [!p.birthday && 'birthday', everyOf(p) == null && 'rhythm', !splitGroups(p.groups).length && 'group'].filter(Boolean);
const bdayShort = p => p.birthday ? fmt(p.birthday, { day: 'numeric', month: 'short' }) : '';
/* A birthday counts as done once there was contact from 3 days before it (for a child: with a parent). */
function bdayDone(p, date) { const who = parentsOf(p).length ? parentsOf(p) : [p]; return who.some(x => x.last_seen && x.last_seen >= addDays(date, -3)); }

function personForm(p = {}) {
  const [by, bm, bd] = p.birthday ? p.birthday.split('-').map(Number) : [null, null, null], links = pplUi.links || parseLinks(p.links);
  return `<form id="personForm" class="form"${p.row_id ? ` data-row="${p.row_id}"` : ''}>
    <label>Name<input name="name" required value="${esc(p.name || '')}" autocomplete="off"></label>
    <div class="three"><label>Birthday day<input name="bd" inputmode="numeric" value="${bd || ''}" autocomplete="off"></label>
      <label>Month<select name="bm"><option value=""></option>${MONTHS.map((m, i) => `<option value="${i + 1}"${bm === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>Year (optional)<input name="by" inputmode="numeric" value="${by && by > NO_YEAR ? by : ''}" autocomplete="off"></label></div>
    <div class="two"><label>Groups (comma between)<input name="groups" value="${esc(p.groups || '')}" autocomplete="off" list="groupList"></label>
      <label>Rhythm<select name="every">${RHYTHMS.map(([v, l]) => `<option value="${v}"${String(everyOf(p) ?? '') === v ? ' selected' : ''}>${l}</option>`).join('')}${everyOf(p) != null && ![0, 7, 90].includes(everyOf(p)) ? `<option value="${everyOf(p)}" selected>Every ${everyOf(p)} days</option>` : ''}</select></label></div>
    <datalist id="groupList">${[...new Set((hub.rows.people || []).flatMap(x => splitGroups(x.groups)))].sort().map(g => `<option value="${esc(g)}">`).join('')}</datalist>
    <div class="two"><label>Last contact<input type="date" name="seen" value="${esc(p.last_seen || '')}"></label><label class="check"><input type="checkbox" name="tosee"${p.to_see ? ' checked' : ''}> Want to see soon</label></div>
    <div class="ppl"><span class="sub">Linked to</span>${links.map((l, i) => `<button type="button" class="chip on" data-unlink="${i}">${esc(l.rel.toLowerCase())}: ${esc(personName(l.id) || l.id)} ×</button>`).join('')}
      <select name="rel" aria-label="Relation">${Object.keys(RELBACK).map(r => `<option>${r}</option>`).join('')}</select><input name="lwho" list="peopleList" placeholder="Person" aria-label="Linked person" autocomplete="off"><button type="button" class="chip" data-act="addlink">Add</button></div>
    <datalist id="peopleList">${(hub.rows.people || []).filter(x => x.id !== p.id).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    <label>Note<input name="notes" value="${esc(p.notes || '')}" autocomplete="off"></label>
    <div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" data-pact="cancel">Cancel</button>${p.row_id ? `<button type="button" class="linkbtn danger" data-pact="delete" data-row="${p.row_id}">Delete</button>` : ''}</div>
  </form>`;
}
const planForm = p => `<div class="pick col">${eventFormHtml({ _kind: 'Catch-up', title: 'Catch-up with ' + p.name, people: p.id, date: todayIso(), _cancel: true }, 'catchForm')}</div>`;

function dueHtml() {
  const t = todayIso(), ppl = hub.rows.people || [];
  const bd = ppl.map(p => ({ p, b: nextBday(p, t) })).filter(x => x.b && x.b.days <= 30).sort((a, b) => a.b.days - b.b.days);
  const bdays = bd.map(({ p, b }) => { const par = parentsOf(p), done = bdayDone(p, b.date);
    return `<div class="row${done ? ' faded' : ''}"><span class="cdate">${esc(fmt(b.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>
      <span class="grow">${esc(p.name)}${b.turning ? ' turns ' + b.turning : ''}<span class="muted">${par.length ? ' · ' + esc(par.map(x => x.name).join(' & ')) + '’s' : splitGroups(p.groups)[0] ? ' · ' + esc(splitGroups(p.groups)[0]) : ''}</span></span>
      <span class="away">${awayWord(b.days)}</span><button type="button" class="chip${done ? ' on' : ''}" data-bdone="${p.row_id}" data-date="${b.date}"${done ? ' disabled' : ''}>${done ? '✓ Done' : 'Done'}</button></div>`; }).join('');
  const due = dueList(), groups = {};
  due.forEach(p => { const g = splitGroups(p.groups)[0] || 'No group'; (groups[g] = groups[g] || []).push(p); });
  const dueRows = Object.keys(groups).sort().map(g => `<div class="gname">${esc(g)}</div>${groups[g].map(p => `<div class="drow"><div class="row"><span class="grow">${esc(p.name)}<span class="muted"> · last contact ${esc(agoWord(sinceOf(p)))}</span></span>
      <button type="button" class="linkbtn" data-plan="${p.row_id}">Plan a catch-up</button><button type="button" class="chip" data-touch="${p.row_id}">In touch today</button></div>${pplUi.planFor === p.row_id ? planForm(p) : ''}</div>`).join('')}`).join('');
  const seen = new Set(), ups = (hub.rows.plan || []).filter(x => x.date && (x.end_date || x.date) >= t && !x.done && peopleIds(x).length && !seen.has(x.id) && seen.add(x.id)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  return `<div class="pair"><section class="sec" aria-label="Birthdays next 30 days"><div class="h2line"><h2>Birthdays · next 30 days</h2><span class="sub">${bd.length}</span></div>${bdays || '<p class="muted">None in the next 30 days.</p>'}</section>
    <section class="sec" aria-label="Due for contact"><div class="h2line"><h2>Due for contact</h2><span class="sub">${due.length}</span></div>${dueRows || '<p class="muted">Nobody is due.</p>'}</section></div>
    <section class="sec" aria-label="Catch-ups planned"><div class="h2line"><h2>Catch-ups planned</h2><a class="sub" href="#calendar">From the Calendar</a></div>
      ${ups.map(x => `<div class="row"><span class="cdate">${esc(fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="grow">${esc(x.title)}<span class="muted"> · ${esc(peopleNames(x))}</span></span><span class="away">${awayWord(dayDiff(t, x.date))}</span></div>`).join('') || '<p class="muted">Nothing planned. Plan one from Due for contact, or add people to a Calendar item.</p>'}</section>`;
}
function peopleHtml() {
  const ppl = (hub.rows.people || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))), groups = [...new Set(ppl.flatMap(p => splitGroups(p.groups)))].sort();
  const count = g => g === 'All' ? ppl.length : g === 'Missing' ? ppl.filter(p => missingOf(p).length).length : ppl.filter(p => splitGroups(p.groups).includes(g)).length;
  const list = ppl.filter(p => pplUi.group === 'All' || (pplUi.group === 'Missing' ? missingOf(p).length : splitGroups(p.groups).includes(pplUi.group)));
  const row = p => { const open = pplUi.open === p.row_id, kids = childrenOf(p), miss = missingOf(p), rels = relationsOf(p).filter(r => r.rel !== 'Parent of');
    let card = '';
    if (open && pplUi.editing === p.row_id) card = `<div class="bcard">${personForm(p)}</div>`;
    else if (open) { const nb = nextBday(p, todayIso()), pl = plannedFor(p)[0];
      const facts = [['Birthday', p.birthday ? bdayShort(p) + (nb && nb.turning ? ' · turns ' + nb.turning : '') : ''], ['Children', kids.map(k => k.name + (k.birthday ? ' (' + bdayShort(k) + ')' : '')).join(', ')],
        ['Linked', rels.map(r => r.rel.toLowerCase() + ': ' + r.p.name).join(', ')], ['Rhythm', rhythmOf(p)], ['Last contact', p.last_seen ? fmt(p.last_seen, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + agoWord(sinceOf(p)) : ''],
        ['Next', pl ? fmt(pl.date, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + pl.title : ''], ['Note', p.notes]];
      card = `<div class="bcard"><dl class="facts">${facts.filter(f => f[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <div class="actions wrap"><button type="button" class="chip" data-plan="${p.row_id}">Plan a catch-up</button><button type="button" class="chip" data-touch="${p.row_id}">In touch today</button><button type="button" class="linkbtn" data-pact="edit" data-row="${p.row_id}">Edit</button></div>
        ${pplUi.planFor === p.row_id ? planForm(p) : ''}</div>`; }
    return `<div class="brow${open ? ' open' : ''}"><button type="button" class="prow as-btn" data-popen="${p.row_id}" aria-expanded="${open}">
      <span class="pname">${esc(p.name)}${kids.length ? `<span class="muted"> + ${esc(kids.map(k => k.name).join(', '))}</span>` : ''}${pplUi.group === 'Missing' && miss.length ? `<span class="miss"> no ${esc(miss.join(', '))}</span>` : ''}</span>
      <span class="pcol">${esc(splitGroups(p.groups).join(', '))}</span><span class="pcol">${esc(rhythmOf(p))}</span><span class="pcol">${esc(p.last_seen ? agoWord(sinceOf(p)) : '')}</span><span class="pcol">${esc(bdayShort(p))}</span></button>${card}</div>`; };
  return `<div class="chips">${['All', 'Missing', ...groups].map(g => `<button type="button" class="chip${pplUi.group === g ? ' on' : ''}${g === 'Missing' ? ' warn' : ''}" data-group="${esc(g)}">${esc(g)} <span class="muted">${count(g)}</span></button>`).join('')}</div>
    <section class="sec" aria-label="People"><div class="prow phead2"><span class="pname">Name</span><span class="pcol">Groups</span><span class="pcol">Rhythm</span><span class="pcol">Last contact</span><span class="pcol">Birthday</span></div>
    ${list.map(row).join('') || '<p class="muted">Nobody here.</p>'}</section>`;
}
function yearBdays() {
  const by = MONTHS.map(() => []);
  (hub.rows.people || []).filter(p => p.birthday).forEach(p => { const nb = nextBday(p, todayIso()); by[Number(p.birthday.slice(5, 7)) - 1].push({ d: Number(p.birthday.slice(8, 10)), p, turning: nb && nb.turning }); });
  return `<div class="bmonths">${MONTHS.map((m, i) => `<section class="sec" aria-label="${m}"><h2>${m}</h2>${by[i].sort((a, b) => a.d - b.d).map(x => `<div class="krow"><span class="bd">${x.d}</span><span class="grow">${esc(x.p.name)}${x.turning ? `<span class="muted"> · turns ${x.turning}</span>` : ''}${parentsOf(x.p).length ? `<span class="muted"> · ${esc(parentsOf(x.p).map(q => q.name).join(' & '))}’s</span>` : ''}</span></div>`).join('') || '<p class="muted">–</p>'}</section>`).join('')}</div>`;
}
views.people = {
  tables: ['people', 'plan'],
  draw(main) {
    const tab = (k, label) => `<button type="button" role="tab" class="seg${pplUi.tab === k ? ' on' : ''}" aria-selected="${pplUi.tab === k}" data-ptab="${k}">${label}</button>`;
    main.innerHTML = `<header class="head"><h1>Family &amp; Friends</h1><div class="hgroup"><div role="tablist" aria-label="View" class="segs">${tab('due', 'Due')}${tab('people', 'People · ' + (hub.rows.people || []).length)}${tab('year', 'Birthdays')}</div>
      <button type="button" class="btn" data-pact="add">+ Add person</button></div></header>
      ${pplUi.adding ? `<section class="sec" aria-label="New person"><h2>New person</h2>${personForm({})}</section>` : ''}
      ${pplUi.tab === 'people' ? peopleHtml() : pplUi.tab === 'year' ? yearBdays() : dueHtml()}`;
  }
};
window.peopleDueCount = () => hub.rows.people && hub.rows.plan ? dueList().length : null;

const findPerson = id => (hub.rows.people || []).find(p => String(p.row_id) === String(id));
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-ptab],[data-group],[data-popen],[data-pact],[data-plan],[data-touch],[data-bdone],[data-unlink],[data-act="addlink"],#catchForm [data-act="evCancel"]'); if (!el) return;
  try {
    if (el.dataset.ptab) { pplUi.tab = el.dataset.ptab; pplUi.planFor = null; draw(); }
    else if (el.dataset.group) { pplUi.group = el.dataset.group; pplUi.open = null; draw(); }
    else if (el.dataset.popen) { const id = Number(el.dataset.popen); pplUi.open = pplUi.open === id ? null : id; pplUi.editing = pplUi.planFor = null; pplUi.links = null; draw(); }
    else if (el.dataset.plan) { const id = Number(el.dataset.plan); pplUi.planFor = pplUi.planFor === id ? null : id; draw(); }
    else if (el.dataset.act === 'evCancel') { pplUi.planFor = null; draw(); }
    else if (el.dataset.touch) { const p = findPerson(el.dataset.touch); if (p) { await hub.patch('people', p, { last_seen: todayIso(), to_see: false }); drawNav(); draw(); toast('In touch with ' + p.name); } }
    else if (el.dataset.bdone) { const p = findPerson(el.dataset.bdone); if (!p) return; const who = parentsOf(p).length ? parentsOf(p) : [p];
      await contactMade(who.map(x => x.id), todayIso()); drawNav(); draw(); }
    else if (el.dataset.unlink != null) { const f = el.closest('form'); pplUi.links = pplUi.links || parseLinks((findPerson(f.dataset.row) || {}).links); pplUi.links.splice(Number(el.dataset.unlink), 1); keepForm(f); }
    else if (el.dataset.act === 'addlink') { const f = el.closest('form'), name = f.elements.lwho.value.trim().toLowerCase(), o = (hub.rows.people || []).find(x => String(x.name).toLowerCase() === name); if (!o) return;
      pplUi.links = pplUi.links || parseLinks((findPerson(f.dataset.row) || {}).links); pplUi.links.push({ id: o.id, rel: f.elements.rel.value }); keepForm(f); }
    else if (el.dataset.pact === 'add') { pplUi.adding = !pplUi.adding; pplUi.links = null; draw(); const f = $('personForm'); if (f) f.elements.name.focus(); }
    else if (el.dataset.pact === 'cancel') { pplUi.adding = false; pplUi.editing = null; pplUi.links = null; draw(); }
    else if (el.dataset.pact === 'edit') { pplUi.editing = Number(el.dataset.row); pplUi.links = null; draw(); }
    else if (el.dataset.pact === 'delete') { const p = findPerson(el.dataset.row); if (!p || !confirm('Delete ' + p.name + '?')) return; await hub.del('people', p); pplUi.open = pplUi.editing = null; drawNav(); draw(); }
  } catch (x) { fail(x); }
});
/* Redraw the person form with its links changed, keeping what was typed. */
function keepForm(f) {
  const vals = {}; [...f.elements].forEach(x => { if (x.name) vals[x.name] = x.type === 'checkbox' ? x.checked : x.value; });
  draw(); const g = $('personForm'); if (!g) return;
  Object.entries(vals).forEach(([k, v]) => { const x = g.elements[k]; if (!x || k === 'lwho') return; if (x.type === 'checkbox') x.checked = v; else x.value = v; });
}
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'personForm' && f.id !== 'catchForm') return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'catchForm') { const p = readEventForm(f); if (!p.title || !p.date) return; await hub.add('plan', p); pplUi.planFor = null; drawNav(); draw(); toast('On the Calendar'); return; }
    const v = n => f.elements[n].value.trim(), d = Number(v('bd')), m = Number(v('bm')), y = Number(v('by')) || NO_YEAR;
    const birthday = d && m && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null, was = findPerson(f.dataset.row);
    const o = { name: v('name'), birthday, groups: splitGroups(v('groups')).join(', '), see_every_days: v('every') === '' ? null : Number(v('every')), last_seen: v('seen') || null, to_see: f.elements.tosee.checked, notes: v('notes'), links: linkStr(pplUi.links || parseLinks(was && was.links)) };
    if (!o.name) return;
    if (was) await hub.patch('people', was, o); else await hub.add('people', { id: newId('p'), ...o });
    pplUi.adding = false; pplUi.editing = null; pplUi.links = null; drawNav(); draw(); toast('Saved');
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
