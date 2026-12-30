/* Life Hub: Money. Items (the buy list by category, with projects) and Plan (the planned buys spaced across the next pays).
   Tables from supabase/07-life-hub-drop2.sql: buys, payments (buys.staple from 09-life-hub-staples.sql). Nothing about the plan is stored: it is worked out each time,
   so a slot that passes unbought simply moves on. */
'use strict';

const MCATS = ['Clothing', 'Home', 'Office & Tech', 'Hobbies', 'Media', 'Pet', 'Health', 'Other'];
const STAGES = ['Idea', 'Researched', 'Slotted', 'Bought'];
const PAYS_AHEAD = 8;
const moneyUi = { tab: 'items', cat: null, open: null, q: '', adding: false, editing: null, starFor: null, payAdding: false };
const money$ = n => n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-AU', { maximumFractionDigits: Number(n) % 1 ? 2 : 0 });
const priceOf = b => b.rrp == null ? null : Number(b.rrp) * (Number(b.qty) || 1);
const notBought = b => b.stage !== 'Bought';
/* A staple once bought lives in Staples only; on the buy list again it shows in its category like any buy. */
const inStaples = b => !!b.staple && !notBought(b);
const mset = (k, d) => { const v = Number(hub.setting(k, d)); return Number.isFinite(v) ? v : d; };

/* ---------- the plan: place each marked buy in a pay (pure: rows in, columns out) ---------- */
function planBuys(buys, payments, pays, o) {
  const n = pays.length, cols = pays.map(d => ({ date: d, lines: [], room: o.budget, media: o.media, mediaLines: [] })), tray = [];
  const periodOf = d => { if (!d || !n || d >= addDays(pays[n - 1], 14)) return -1; let i = n - 1; while (i > 0 && pays[i] > d) i--; return i; };
  (payments || []).forEach(p => { if (!p.date || p.date < pays[0]) return; const i = periodOf(p.date); if (i < 0) return;
    cols[i].lines.push({ kind: 'pay', what: p.name, amt: Number(p.amount) || 0, savings: !!p.from_savings, star: !!p.starred, row: p.row_id });
    if (!p.from_savings) cols[i].room -= Number(p.amount) || 0; });
  const order = (buys || []).filter(b => b.plan_it && notBought(b)).sort((a, b) =>
    String(a.needed_date || '9999').localeCompare(String(b.needed_date || '9999')) || (b.starred - a.starred) ||
    String(a.project || '~').localeCompare(String(b.project || '~')) || (Number(a.sort_order) || 999) - (Number(b.sort_order) || 999) ||
    (Number(a.priority) || 9) - (Number(b.priority) || 9) || a.row_id - b.row_id);
  let pi4Until = -1;
  const lastOk = b => { if (!b.needed_date) return n - 1; let i = n - 1; while (i >= 0 && pays[i] > b.needed_date) i--; return i; };
  order.forEach(b => {
    const price = priceOf(b), line = { kind: 'buy', what: b.item, amt: price, row: b.row_id, star: !!b.starred };
    if (price == null) { tray.push({ b, why: 'No price yet' }); return; }
    if (b.starred && b.star_date) { const i = periodOf(b.star_date); if (i >= 0) { cols[i].lines.push(line); cols[i].room -= price; return; } }
    const last = lastOk(b);
    if (b.category === 'Media' && price <= o.media) {
      for (let i = 0; i <= last; i++) if (cols[i].media >= price) { cols[i].mediaLines.push(line); cols[i].media -= price; return; }
    }
    if (price <= o.budget) {
      for (let i = 0; i <= last; i++) if (cols[i].room >= price) { cols[i].lines.push(line); cols[i].room -= price; return; }
      tray.push({ b, why: b.needed_date && last < n - 1 ? 'No room before ' + fmt(b.needed_date, { day: 'numeric', month: 'short' }) : 'No room in the next ' + n + ' pays' }); return;
    }
    if (price <= o.pi4Max) {
      const q = Math.round(price / 4 * 100) / 100;
      for (let i = Math.max(0, pi4Until + 1); i + 3 < n && i <= last; i++) {
        if ([0, 1, 2, 3].every(k => cols[i + k].room >= q)) {
          [0, 1, 2, 3].forEach(k => { cols[i + k].lines.push({ ...line, amt: q, part: (k + 1) + '/4' }); cols[i + k].room -= q; });
          pi4Until = i + 3; return;
        }
      }
      tray.push({ b, why: pi4Until >= 0 ? 'Pay in 4 busy until ' + fmt(pays[pi4Until], { day: 'numeric', month: 'short' }) : 'No room for Pay in 4 yet' }); return;
    }
    tray.push({ b, why: 'Saving goal: about ' + money$(Math.ceil(price / 10)) + ' a pay over 10 pays' });
  });
  return { cols, tray };
}
const thePlan = () => planBuys(hub.rows.buys, hub.rows.payments, paydays(addDays(todayIso(), -13), PAYS_AHEAD * 14).slice(0, PAYS_AHEAD),
  { budget: mset('money_budget', 450), media: mset('money_media', 100), pi4Max: mset('money_pi4_max', 2000) });
function slotOf(b) { const p = thePlan(); for (const c of p.cols) if (c.lines.concat(c.mediaLines).some(l => l.row === b.row_id)) return c.date; return null; }

/* ---------- forms ---------- */
function buyFormHtml(b = {}, id = 'buyForm') {
  const full = !!b.row_id, projects = [...new Set((hub.rows.buys || []).map(x => x.project).filter(Boolean))].sort();
  const inp = (label, name, extra = '') => `<label>${label}<input name="${name}" value="${esc(b[name] == null ? '' : b[name])}" autocomplete="off"${extra}></label>`;
  return `<form id="${id}" class="form" data-form="buy"${full ? ` data-row="${b.row_id}"` : ''}>
    <label>Item or idea<input name="what" value="${esc(b.item || '')}" autocomplete="off" required></label>
    <div class="two">${inp('RRP (optional)', 'rrp', ' inputmode="decimal"')}<label>Category<select name="category">${MCATS.map(c => `<option${c === (b.category || moneyUi.cat || 'Other') ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
    <div class="two">${inp('Project (optional)', 'project', ' list="projList"')}${inp('Link (optional)', 'link')}</div>
    <datalist id="projList">${projects.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
    ${full ? `<div class="two"><label>Stage<select name="stage">${STAGES.map(s => `<option${s === b.stage ? ' selected' : ''}>${s}</option>`).join('')}</select></label>${inp('Lowest sale seen', 'sale_low', ' inputmode="decimal"')}</div>
    <div class="two">${inp('Waiting for', 'waiting_for', ' list="waitList"')}${inp('Needed by', 'needed_by')}</div>
    <datalist id="waitList"><option value="Sale"><option value="Release"><option value="Research"></datalist>
    <div class="two"><label>Needed by date${dateField('needed_date', b.needed_date || '')}</label>${inp('Order in project', 'sort_order', ' inputmode="numeric"')}</div>
    <div class="two">${inp('Qty', 'qty', ' inputmode="numeric"')}${inp('Room', 'room')}</div>` : ''}
    ${inp('Note (optional)', 'note')}
    <div class="actions"><button class="btn">Save</button>${full || id === 'buyAdd' ? '<button type="button" class="btn ghost" data-mact="cancel">Cancel</button>' : ''}${full ? `<button type="button" class="linkbtn danger" data-mact="delete" data-row="${b.row_id}">Delete</button>` : ''}</div>
  </form>`;
}
function readBuyForm(f, was) {
  const v = n => f.elements[n] ? f.elements[n].value.trim() : undefined, num = n => { const s = v(n); if (s === undefined) return undefined; if (!s) return null; const x = Number(s.replace(/[$,]/g, '')); return Number.isFinite(x) ? x : null; };
  const o = { item: v('what'), rrp: num('rrp'), category: v('category'), project: v('project') || null, link: v('link') || null, note: v('note') || null };
  if (f.elements.stage) Object.assign(o, { stage: v('stage'), sale_low: num('sale_low'), waiting_for: v('waiting_for') || null, needed_by: v('needed_by') || null, needed_date: v('needed_date') || null, sort_order: num('sort_order'), qty: num('qty') || 1, room: v('room') || null });
  if (!was) { o.id = newId('b'); o.stage = o.rrp != null ? 'Researched' : 'Idea'; o.qty = 1; }
  return o;
}

/* ---------- drawing ---------- */
function buyRow(b) {
  const open = moneyUi.open === b.row_id, sub = [b.room, b.waiting_for].filter(Boolean).join(' · ');
  let card = '';
  if (open && moneyUi.editing === b.row_id) card = `<div class="bcard">${buyFormHtml(b, 'buyEdit')}</div>`;
  else if (open) {
    const slot = b.plan_it && notBought(b) ? slotOf(b) : null;
    const facts = [['RRP', money$(b.rrp) + (Number(b.qty) > 1 ? ' × ' + b.qty : '')], ['Lowest sale seen', money$(b.sale_low)], ['Stage', b.stage], ['Waiting for', b.waiting_for], ['Project', b.project], ['Needed by', [b.needed_by, b.needed_date && fmt(b.needed_date, { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' · ')],
      ['Planned for', b.plan_it && notBought(b) ? (slot ? 'Pay, ' + fmt(slot, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Not placed yet (see Plan)') : ''], [notBought(b) ? 'Last bought' : 'Bought', b.bought_on ? fmt(b.bought_on, { day: 'numeric', month: 'short', year: 'numeric' }) + (b.paid != null ? ' · ' + money$(b.paid) : '') : ''],
      ['Link', b.link ? `<a href="${esc(b.link)}" target="_blank" rel="noopener">Shop ↗</a>` : ''], ['Note', esc(b.note || '')]];
    card = `<div class="bcard"><dl class="facts">${facts.filter(f => f[1]).map(([k, v]) => `<dt>${k}</dt><dd>${k === 'Link' || k === 'Note' ? v : esc(v)}</dd>`).join('')}</dl>
      ${moneyUi.starFor === b.row_id ? `<form id="starForm" class="line" data-row="${b.row_id}">${dateField('d', b.needed_date || todayIso(), { required: true, aria: 'Date for the calendar' })}<button class="btn">Put on calendar</button><button type="button" class="btn ghost" data-mact="unstarpick">Cancel</button></form>` : ''}
      ${notBought(b) ? `<div class="actions wrap">${b.starred ? `<button type="button" class="chip on" data-mact="unstar" data-row="${b.row_id}">★ ${b.star_date ? esc(fmt(b.star_date, { day: 'numeric', month: 'short' })) : 'On calendar'} · Remove</button>` : `<button type="button" class="chip" data-mact="star" data-row="${b.row_id}">★ Put on calendar</button>`}
        <button type="button" class="chip${b.plan_it ? ' on' : ''}" data-mact="planit" data-row="${b.row_id}">${b.plan_it ? 'Planned ✓' : 'Plan it'}</button>
        <button type="button" class="chip" data-mact="bought" data-row="${b.row_id}">Bought</button>
        <button type="button" class="linkbtn" data-mact="edit" data-row="${b.row_id}">Edit</button></div>`
      : `<div class="actions wrap">${b.staple ? `<button type="button" class="chip" data-mact="again" data-row="${b.row_id}">Need another</button>` : ''}<button type="button" class="chip${b.staple ? ' on' : ''}" data-mact="staple" data-row="${b.row_id}">${b.staple ? 'Staple ✓' : 'Keep as staple'}</button><button type="button" class="chip" data-mact="unbuy" data-row="${b.row_id}">Not bought after all</button><button type="button" class="linkbtn" data-mact="edit" data-row="${b.row_id}">Edit</button></div>`}</div>`;
  }
  return `<div class="brow${open ? ' open' : ''}"><button type="button" class="row as-btn" data-mopen="${b.row_id}" aria-expanded="${open}"><span class="star">${b.starred ? '★' : ''}</span>
    <span class="grow">${esc(b.item)}${sub ? `<span class="muted"> · ${esc(sub)}</span>` : ''}</span><span class="tag t-${b.stage === 'Bought' ? 'oth' : b.stage === 'Idea' ? 'work' : 'home'}">${esc(b.stage)}</span><span class="price">${esc(money$(priceOf(b)))}</span></button>${card}</div>`;
}
function catCards(all) {
  return `<div class="cards">${MCATS.map(c => {
    const list = all.filter(b => (b.category || 'Other') === c && notBought(b)), prod = list.filter(b => b.stage !== 'Idea').length, ideas = list.length - prod;
    const projects = [...new Set(list.map(b => b.project).filter(Boolean))];
    const next = list.slice().sort((a, b) => String(a.needed_date || '9999').localeCompare(String(b.needed_date || '9999')) || (b.plan_it - a.plan_it) || (Number(a.priority) || 9) - (Number(b.priority) || 9) || a.row_id - b.row_id)[0];
    return `<button type="button" class="card" data-mcat="${esc(c)}"><span class="cname">${esc(c)}</span><span class="sub">${prod} product${prod === 1 ? '' : 's'} · ${ideas} idea${ideas === 1 ? '' : 's'}</span>
      <span class="sub">${projects.length ? 'Projects: ' + esc(projects.join(', ')) : ' '}</span><span class="cnext">${next ? 'Next: ' + esc(next.item) : 'Nothing to buy'}</span></button>`; }).join('')}</div>`;
}
function catHtml(all, c) {
  const list = all.filter(b => (b.category || 'Other') === c), open = list.filter(notBought), bought = list.filter(b => !notBought(b) && !b.staple);
  const byP = {}; open.filter(b => b.project).forEach(b => { (byP[b.project] = byP[b.project] || []).push(b); });
  const sortP = (a, b) => (Number(a.sort_order) || 999) - (Number(b.sort_order) || 999) || a.row_id - b.row_id, sortI = (a, b) => (Number(a.priority) || 9) - (Number(b.priority) || 9) || (priceOf(a) || 0) - (priceOf(b) || 0) || a.row_id - b.row_id;
  const loose = open.filter(b => !b.project), prods = loose.filter(b => b.stage !== 'Idea').sort(sortI), ideas = loose.filter(b => b.stage === 'Idea').sort(sortI);
  const total = l => l.reduce((s, b) => s + (priceOf(b) || 0), 0);
  return `<button type="button" class="linkbtn back" data-mcat="">← All categories</button>
    <div class="h2line"><h2 class="big">${esc(c)}</h2><span class="sub">${open.length} to buy · about ${money$(total(open))}</span></div>
    ${Object.keys(byP).sort().map(p => { const l = byP[p].sort(sortP); return `<section class="sec" aria-label="${esc(p)}"><div class="h2line"><h2>Project · ${esc(p)}</h2><span class="sub">${l.length} items · about ${money$(total(l))}</span></div>${l.map(buyRow).join('')}</section>`; }).join('')}
    <div class="pair"><section class="sec" aria-label="Products"><div class="h2line"><h2>Products</h2><span class="sub">${prods.length}</span></div>${prods.map(buyRow).join('') || '<p class="muted">None.</p>'}</section>
    <section class="sec" aria-label="Ideas"><div class="h2line"><h2>Ideas</h2><span class="sub">${ideas.length}</span></div>${ideas.map(buyRow).join('') || '<p class="muted">None.</p>'}</section></div>
    ${bought.length ? `<section class="sec" aria-label="Bought"><div class="h2line"><h2>Bought</h2><span class="sub">${bought.length}</span></div>${bought.sort((a, b) => String(b.bought_on || '').localeCompare(String(a.bought_on || ''))).map(buyRow).join('')}</section>` : ''}`;
}
function staplesHtml(all) {
  const st = all.filter(b => b.staple), stocked = st.filter(inStaples).sort((a, b) => String(a.item).localeCompare(String(b.item))), need = st.filter(notBought).sort((a, b) => String(a.item).localeCompare(String(b.item)));
  return `<div class="pair"><section class="sec" aria-label="Staples"><div class="h2line"><h2>Staples</h2><span class="sub">${stocked.length}</span></div>${stocked.map(buyRow).join('') || '<p class="muted">None yet. Mark a bought item Keep as staple.</p>'}</section>
    <section class="sec" aria-label="On the buy list"><div class="h2line"><h2>On the buy list</h2><span class="sub">${need.length}</span></div>${need.map(buyRow).join('') || '<p class="muted">None.</p>'}</section></div>`;
}
function planHtml() {
  const { cols, tray } = thePlan(), t = todayIso(), pays = (hub.rows.payments || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const line = l => `<div class="pline${l.savings ? ' muted' : ''}"><span class="amt">${esc(money$(l.amt))}</span><span class="grow">${l.star ? '★ ' : ''}${esc(l.what)}${l.part ? ' · Pay in 4, ' + l.part : ''}${l.savings ? ' · from savings' : ''}</span></div>`;
  return `<div class="paycols">${cols.map(c => `<section class="paycol" aria-label="Pay ${esc(c.date)}"><div class="pdate2">${esc(fmt(c.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${c.date <= t ? ' · this pay' : ''}</div>
      ${c.lines.map(line).join('') || '<div class="muted pline">Nothing planned</div>'}
      <div class="media sub">Media ${money$(mset('money_media', 100))}${c.mediaLines.length ? ' · ' + esc(c.mediaLines.map(l => l.what).join(', ')) : ''}</div></section>`).join('')}</div>
    <section class="sec" aria-label="Not placed yet"><div class="h2line"><h2>Marked to plan, not placed yet</h2><span class="sub">${tray.length}</span></div>
      ${tray.map(x => `<div class="row wraprow"><span class="grow">${esc(x.b.item)}${priceOf(x.b) != null ? ' · ' + money$(priceOf(x.b)) : ''}${x.b.needed_by ? `<span class="muted"> · ${esc(x.b.needed_by)}</span>` : ''}</span><span class="sub">${esc(x.why)}</span></div>`).join('') || '<p class="muted">Everything marked is placed.</p>'}</section>
    <div class="pair"><section class="sec" aria-label="Known payments"><div class="h2line"><h2>Known payments</h2><button type="button" class="linkbtn" data-mact="payadd">+ Add a payment</button></div>
      ${moneyUi.payAdding ? `<form id="payForm" class="form"><label>What<input name="name" required autocomplete="off"></label><div class="two"><label>Amount<input name="amount" inputmode="decimal" required autocomplete="off"></label><label>Date${dateField('date', todayIso(), { required: true })}</label></div>
        <label class="check"><input type="checkbox" name="savings"> From savings</label><label class="check"><input type="checkbox" name="star"> ★ Put on calendar</label><div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" data-mact="paycancel">Cancel</button></div></form>` : ''}
      ${pays.filter(p => !p.date || p.date >= addDays(t, -14)).map(p => `<div class="row"><span class="cdate">${p.date ? esc(fmt(p.date, { day: 'numeric', month: 'short', year: 'numeric' })) : ''}</span><span class="grow">${p.starred ? '★ ' : ''}${esc(p.name)}${p.from_savings ? '<span class="muted"> · from savings</span>' : ''}</span><span class="price">${esc(money$(p.amount))}</span><button type="button" class="linkbtn" data-mact="paydel" data-row="${p.row_id}" aria-label="Remove ${esc(p.name)}">×</button></div>`).join('') || '<p class="muted">None.</p>'}</section>
    <section class="sec" aria-label="Plan settings"><h2>Plan settings</h2><form id="planSet" class="form">
      <div class="three"><label>Each pay<input name="money_budget" inputmode="numeric" value="${mset('money_budget', 450)}"></label><label>Media each pay<input name="money_media" inputmode="numeric" value="${mset('money_media', 100)}"></label><label>Pay in 4 up to<input name="money_pi4_max" inputmode="numeric" value="${mset('money_pi4_max', 2000)}"></label></div>
      <div class="actions"><button class="btn ghost">Save settings</button></div></form></section></div>`;
}
views.money = {
  tables: ['buys', 'payments', 'settings', 'plan'],
  draw(main) {
    const all = hub.rows.buys || [], q = moneyUi.q.trim().toLowerCase();
    const tab = (k, label) => `<button type="button" role="tab" class="seg${moneyUi.tab === k ? ' on' : ''}" aria-selected="${moneyUi.tab === k}" data-mtab="${k}">${label}</button>`;
    let body;
    if (moneyUi.tab === 'plan') body = planHtml();
    else if (moneyUi.tab === 'staples') body = staplesHtml(all);
    else {
      const hits = q ? all.filter(b => [b.item, b.note, b.project, b.room, b.category].some(s => String(s || '').toLowerCase().includes(q))) : [];
      body = `<div class="jot"><input id="mq" placeholder="Search the buy list" aria-label="Search the buy list" value="${esc(moneyUi.q)}" autocomplete="off"></div>
        ${moneyUi.adding ? `<section class="sec" aria-label="New buy"><h2>New buy</h2>${buyFormHtml({}, 'buyAdd')}</section>` : ''}
        ${q ? `<section class="sec" aria-label="Found"><div class="h2line"><h2>Found</h2><span class="sub">${hits.length}</span></div>${hits.map(buyRow).join('') || '<p class="muted">Nothing matches.</p>'}</section>` : moneyUi.cat ? catHtml(all, moneyUi.cat) : catCards(all)}`;
    }
    main.innerHTML = `<header class="head"><h1>Money</h1><div class="hgroup"><div role="tablist" aria-label="View" class="segs">${tab('items', 'Items')}${tab('plan', 'Plan')}${tab('staples', 'Staples')}</div><button type="button" class="btn" data-mact="add">+ New buy</button></div></header>${body}`;
  }
};

/* ---------- events ---------- */
const findBuy = id => (hub.rows.buys || []).find(b => String(b.row_id) === String(id));
async function unstar(b) {
  if (b.plan_id) { await hub.need(['plan']); const p = (hub.rows.plan || []).find(x => x.id === b.plan_id); if (p) await hub.del('plan', p); }
  await hub.patch('buys', b, { starred: false, star_date: null, plan_id: null });
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-mtab],[data-mcat],[data-mopen],[data-mact]'); if (!el) return;
  try {
    if (el.dataset.mtab) { moneyUi.tab = el.dataset.mtab; draw(); return; }
    if (el.dataset.mcat != null) { moneyUi.cat = el.dataset.mcat || null; moneyUi.open = null; draw(); window.scrollTo(0, 0); return; }
    if (el.dataset.mopen) { const id = Number(el.dataset.mopen); moneyUi.open = moneyUi.open === id ? null : id; moneyUi.editing = moneyUi.starFor = null; draw(); return; }
    const act = el.dataset.mact, b = findBuy(el.dataset.row);
    if (act === 'add') { moneyUi.adding = !moneyUi.adding; moneyUi.tab = 'items'; draw(); const f = $('buyAdd'); if (f) f.elements.what.focus(); }
    else if (act === 'cancel') { moneyUi.adding = false; moneyUi.editing = null; draw(); }
    else if (act === 'edit') { moneyUi.editing = b.row_id; draw(); }
    else if (act === 'delete' && b) { if (!confirm('Delete ' + b.item + '?')) return; if (b.starred) await unstar(b); await hub.del('buys', b); moneyUi.open = moneyUi.editing = null; draw(); toast('Deleted'); }
    else if (act === 'star') { moneyUi.starFor = b.row_id; draw(); }
    else if (act === 'unstarpick') { moneyUi.starFor = null; draw(); }
    else if (act === 'unstar' && b) { await unstar(b); draw(); }
    else if (act === 'planit' && b) {
      const on = !b.plan_it, stage = on ? (b.stage === 'Bought' ? b.stage : 'Slotted') : (b.stage === 'Slotted' ? (b.rrp != null ? 'Researched' : 'Idea') : b.stage);
      await hub.patch('buys', b, { plan_it: on, stage }); draw();
    }
    else if (act === 'bought' && b) { await hub.patch('buys', b, { stage: 'Bought', bought_on: todayIso(), paid: priceOf(b), plan_it: false }); draw(); toast('Bought: ' + b.item); }
    else if (act === 'staple' && b) { await hub.patch('buys', b, { staple: !b.staple }); draw(); toast(b.staple ? 'Not a staple: ' + b.item : 'In Staples: ' + b.item); }
    else if (act === 'again' && b) { await hub.patch('buys', b, { stage: b.rrp != null ? 'Researched' : 'Idea', paid: null, plan_it: false }); draw(); toast('Back on the buy list: ' + b.item); }
    else if (act === 'unbuy' && b) { await hub.patch('buys', b, { stage: b.rrp != null ? 'Researched' : 'Idea', bought_on: null, paid: null }); draw(); }
    else if (act === 'payadd') { moneyUi.payAdding = !moneyUi.payAdding; draw(); }
    else if (act === 'paycancel') { moneyUi.payAdding = false; draw(); }
    else if (act === 'paydel') { const p = (hub.rows.payments || []).find(x => String(x.row_id) === el.dataset.row); if (!p) return;
      if (p.plan_id) { const c = (hub.rows.plan || []).find(x => x.id === p.plan_id); if (c) await hub.del('plan', c); }
      await hub.del('payments', p); draw(); }
  } catch (x) { fail(x); }
});
document.addEventListener('input', e => { if (e.target.id !== 'mq') return; moneyUi.q = e.target.value; clearTimeout(moneyUi._t);
  moneyUi._t = setTimeout(() => { const pos = e.target.selectionStart; draw(); const m = $('mq'); if (m) { m.focus(); m.setSelectionRange(pos, pos); } }, 200); });
async function setSetting(k, v) {
  await hub.need(['settings']); const r = (hub.rows.settings || []).find(x => x.key === k);
  if (r) { if (String(r.value) !== String(v)) await hub.patch('settings', r, { value: String(v) }); } else await hub.add('settings', { key: k, value: String(v), notes: 'Life Hub Money plan' });
}
document.addEventListener('submit', async e => {
  const f = e.target; if (!['buyAdd', 'buyEdit', 'buyForm', 'starForm', 'payForm', 'planSet'].includes(f.id)) return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'buyEdit') { const b = findBuy(f.dataset.row); if (!b) return; const o = readBuyForm(f, b); if (!o.item) return;
      if (o.stage === 'Bought' && b.stage !== 'Bought') Object.assign(o, { bought_on: todayIso(), paid: priceOf({ ...b, ...o }), plan_it: false });
      await hub.patch('buys', b, o); moneyUi.editing = null; draw(); toast('Saved'); }
    else if (f.id === 'buyAdd' || f.id === 'buyForm') { const o = readBuyForm(f); if (!o.item) return; await hub.need(['buys']); await hub.add('buys', o);
      if (f.id === 'buyAdd') { moneyUi.adding = false; draw(); } else { f.reset(); } toast('Added to the buy list'); }
    else if (f.id === 'starForm') {
      const b = findBuy(f.dataset.row), d = f.elements.d.value; if (!b || !d) return;
      await hub.need(['plan']);
      const p = await hub.add('plan', { id: newId('e'), title: 'Buy: ' + b.item, date: d, end_date: null, time: '', notes: priceOf(b) != null ? money$(priceOf(b)) : '', type: withStar('Buy', true), category: 'Home', done: false, countdown: false, people: null });
      await hub.patch('buys', b, { starred: true, star_date: d, plan_id: p.id }); moneyUi.starFor = null; draw(); toast('On the calendar');
    }
    else if (f.id === 'payForm') {
      const o = { id: newId('m'), name: f.elements.name.value.trim(), amount: Number(f.elements.amount.value.replace(/[$,]/g, '')) || 0, date: f.elements.date.value, from_savings: f.elements.savings.checked, starred: f.elements.star.checked, plan_id: null };
      if (!o.name) return;
      if (o.starred) { await hub.need(['plan']); const p = await hub.add('plan', { id: newId('e'), title: o.name, date: o.date, end_date: null, time: '', notes: money$(o.amount), type: withStar('Payment', true), category: 'Home', done: false, countdown: false, people: null }); o.plan_id = p.id; }
      await hub.add('payments', o); moneyUi.payAdding = false; draw();
    }
    else if (f.id === 'planSet') { for (const k of ['money_budget', 'money_media', 'money_pi4_max']) { const v = Number(f.elements[k].value.replace(/[$,]/g, '')); if (Number.isFinite(v) && v >= 0) await setSetting(k, v); } draw(); toast('Saved'); }
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
