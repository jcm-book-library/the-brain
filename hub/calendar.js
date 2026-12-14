/* Life Hub: Calendar. For now an agenda of the next eight weeks with add, edit and delete;
   the Weeks / Months / Year views from the design replace the agenda in the next step of drop 1. */
'use strict';

const calUi = { from: null, adding: false, editing: null };

views.calendar = {
  tables: ['plan', 'people', 'settings'],
  draw(main) {
    const t = todayIso(), from = calUi.from || t, days = [];
    for (let i = 0; i < 56; i++) {
      const d = addDays(from, i), items = planOn(d), ex = extrasOn(d);
      if (!items.length && !ex.length && d !== t) continue;
      days.push(`<section class="sec cday${d === t ? ' today' : ''}" id="d-${d}"><h2>${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
        ${items.map(p => calUi.editing === p.row_id
          ? `<div class="pick col">${eventFormHtml({ ...p, _cancel: true }, 'calEdit')}<button type="button" class="linkbtn danger" data-caldel="${p.row_id}">Delete</button></div>`
          : `<button type="button" class="row as-btn${p.done ? ' done' : ''}" data-caledit="${p.row_id}"><span class="when">${esc(isMulti(p) ? 'All day' : showTime(p.time) || 'Any time')}</span><span class="grow">${hasStar(p.type) ? '★ ' : ''}${esc(p.title)}${p.notes ? `<span class="muted"> · ${esc(p.notes)}</span>` : ''}</span>${tagHtml(tagOf(p))}</button>`).join('')}
        ${ex.map(x => `<div class="row"><span class="when">All day</span><span class="grow">${esc(x.label)}</span>${tagHtml(x.tag)}</div>`).join('')}
        ${!items.length && !ex.length ? '<p class="muted">Nothing on.</p>' : ''}</section>`);
    }
    main.innerHTML = `<header class="head"><h1>Calendar</h1><div class="segs"><button type="button" class="seg" data-calmove="-28">‹</button><button type="button" class="seg" data-calmove="0">Today</button><button type="button" class="seg" data-calmove="28">›</button></div>
      <button type="button" class="btn" data-caladd>Add</button></header>
      ${calUi.adding ? `<section class="sec"><h2>New</h2>${eventFormHtml({ date: from, _cancel: true }, 'calAdd')}</section>` : ''}
      ${days.join('')}`;
    const jump = location.hash.split('/')[1];
    if (jump) { const el = document.getElementById('d-' + jump); if (el) el.scrollIntoView(); }
  }
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-calmove],[data-caladd],[data-caledit],[data-caldel]');
  if (!el) { if (e.target.closest('[data-act="evCancel"]') && route() === 'calendar') { calUi.adding = false; calUi.editing = null; draw(); } return; }
  try {
    if (el.dataset.calmove != null) { const n = Number(el.dataset.calmove); calUi.from = n ? addDays(calUi.from || todayIso(), n) : null; draw(); }
    else if (el.hasAttribute('data-caladd')) { calUi.adding = !calUi.adding; calUi.editing = null; draw(); }
    else if (el.dataset.caledit) { calUi.editing = Number(el.dataset.caledit); calUi.adding = false; draw(); }
    else if (el.dataset.caldel) { const p = (hub.rows.plan || []).find(x => String(x.row_id) === el.dataset.caldel); if (p && confirm('Delete “' + p.title + '”?')) { await hub.del('plan', p); calUi.editing = null; drawNav(); draw(); } }
  } catch (x) { fail(x); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'calAdd' && f.id !== 'calEdit') return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  try {
    const p = readEventForm(f); if (!p.title || !p.date) return;
    if (f.id === 'calAdd') { await hub.add('plan', p); calUi.adding = false; }
    else {
      const was = (hub.rows.plan || []).find(x => x.row_id === calUi.editing); if (!was) return;
      const ch = { title: p.title, date: p.date, end_date: p.end_date, time: p.time, category: p.category, type: withStar(was.type, hasStar(p.type)), notes: p.notes };
      await hub.patch('plan', was, ch); calUi.editing = null;
    }
    drawNav(); draw();
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
