/* Life Hub: Notes. Inbox (status empty: everything captured, and every note from The Brain) and Kept.
   Sorting a note sets status: kept (kept_as = a topic), sent (sent_to = section:id) or gone. Nothing is deleted. */
'use strict';

const KEPT = ['Ideas', 'Reminder', 'Save for later'];
const notesUi = { tab: 'inbox', picking: null, sending: null, moved: [] };
const noteAge = d => { if (!d) return ''; const n = dayDiff(d, todayIso()); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 14 ? n + ' days' : fmt(d, { day: 'numeric', month: 'short', year: n > 300 ? 'numeric' : undefined }); };
const byNew = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.row_id - a.row_id;

views.notes = {
  tables: ['notes', 'plan', 'people'],
  draw(main) {
    const all = hub.rows.notes || [], inbox = all.filter(n => !n.status).sort(byNew);
    const tab = (k, label) => `<button type="button" role="tab" class="seg${notesUi.tab === k ? ' on' : ''}" aria-selected="${notesUi.tab === k}" data-ntab="${k}">${label}</button>`;
    let body;
    if (notesUi.tab === 'inbox') {
      body = `<section class="sec" aria-label="Inbox"><div class="h2line"><h2>Inbox</h2><span class="sub">${inbox.length}</span></div>
        ${inbox.map(n => {
          const pick = notesUi.picking === n.row_id, send = notesUi.sending === n.row_id;
          return `<div class="note${pick || send ? ' open' : ''}" data-note="${n.row_id}"><div class="nline"><span class="grow ntext">${n.topic ? `<span class="ntopic">${esc(n.topic)}</span> ` : ''}${esc(n.note)}</span><span class="age${n.date && dayDiff(n.date, todayIso()) > 14 ? ' old' : ''}">${esc(noteAge(n.date))}</span></div>
            <div class="nact"><span class="sub">Send to</span><button type="button" class="chip" data-send="${n.row_id}">Calendar</button><button type="button" class="chip${pick ? ' on' : ''}" data-keep="${n.row_id}">Keep…</button>
              <button type="button" class="chip quiet" data-gone="${n.row_id}">Let it go</button></div>
            ${pick ? `<div class="pick"><span class="sub">Keep under</span>${KEPT.map(k => `<button type="button" class="chip" data-keepas="${esc(k)}" data-row="${n.row_id}">${esc(k)}</button>`).join('')}</div>` : ''}
            ${send ? `<div class="pick col">${eventFormHtml({ title: n.note.split('\n')[0], date: todayIso(), _cancel: true }, 'sendForm')}</div>` : ''}
          </div>`; }).join('') || '<p class="muted center">Inbox clear.</p>'}
      </section>
      ${notesUi.moved.length ? `<section class="sec" aria-label="Just moved"><h2>Just moved</h2>${notesUi.moved.map((m, i) => `<div class="row"><span class="grow muted">${esc(m.text)}</span><span>→ ${esc(m.to)}</span><button type="button" class="linkbtn" data-undo="${i}">Undo</button></div>`).join('')}</section>` : ''}`;
    } else {
      body = `<div class="kept">${KEPT.map(k => { const list = all.filter(n => n.status === 'kept' && n.kept_as === k).sort(byNew);
        return `<section class="sec" aria-label="${esc(k)}"><div class="h2line"><h2>${esc(k)}</h2><span class="sub">${list.length}</span></div>
          ${list.map(n => `<div class="krow"><span class="grow">${esc(n.note)}</span><span class="age">${esc(noteAge(n.date))}</span><button type="button" class="linkbtn" data-unkeep="${n.row_id}" aria-label="Back to the Inbox" title="Back to the Inbox">↩</button></div>`).join('')}</section>`; }).join('')}</div>`;
    }
    main.innerHTML = `<header class="head"><h1>Notes</h1><div role="tablist" aria-label="View" class="segs">${tab('inbox', 'Inbox')}${tab('kept', 'Kept')}</div></header>
      <form id="noteJot" class="jot"><input id="jot" placeholder="Jot a note" aria-label="Jot a note" autocomplete="off"><button class="btn">Add</button></form>${body}`;
  }
};

async function sortNote(n, ch, to) {
  const before = { status: n.status || null, kept_as: n.kept_as || null, sent_to: n.sent_to || null, sorted_at: n.sorted_at || null };
  await hub.patch('notes', n, { ...ch, sorted_at: new Date().toISOString() });
  notesUi.moved.unshift({ row: n.row_id, before, to, text: String(n.note).split('\n')[0], plan: ch.sent_to && ch.sent_to.startsWith('calendar:') ? ch.sent_to.slice(9) : null });
  notesUi.moved = notesUi.moved.slice(0, 5); notesUi.picking = notesUi.sending = null;
  drawNav(); draw();
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-ntab],[data-keep],[data-keepas],[data-gone],[data-send],[data-undo],[data-unkeep],[data-act="evCancel"]'); if (!el) return;
  const find = id => (hub.rows.notes || []).find(n => String(n.row_id) === String(id));
  try {
    if (el.dataset.ntab) { notesUi.tab = el.dataset.ntab; draw(); }
    else if (el.dataset.keep) { const id = Number(el.dataset.keep); notesUi.picking = notesUi.picking === id ? null : id; notesUi.sending = null; draw(); }
    else if (el.dataset.send) { const id = Number(el.dataset.send); notesUi.sending = notesUi.sending === id ? null : id; notesUi.picking = null; draw(); const f = $('sendForm'); if (f) f.elements.date.focus(); }
    else if (el.dataset.act === 'evCancel') { notesUi.sending = null; draw(); }
    else if (el.dataset.keepas) { const n = find(el.dataset.row); if (n) await sortNote(n, { status: 'kept', kept_as: el.dataset.keepas, sent_to: null }, el.dataset.keepas); }
    else if (el.dataset.gone) { const n = find(el.dataset.gone); if (n) await sortNote(n, { status: 'gone', kept_as: null, sent_to: null }, 'Let go'); }
    else if (el.dataset.unkeep) { const n = find(el.dataset.unkeep); if (n) { await hub.patch('notes', n, { status: null, kept_as: null, sent_to: null, sorted_at: null }); drawNav(); draw(); } }
    else if (el.dataset.undo != null) {
      const m = notesUi.moved[Number(el.dataset.undo)], n = m && find(m.row); if (!n) return;
      if (m.plan) { await hub.need(['plan']); const p = (hub.rows.plan || []).find(x => x.id === m.plan); if (p) await hub.del('plan', p); }
      await hub.patch('notes', n, m.before);
      notesUi.moved.splice(Number(el.dataset.undo), 1); drawNav(); draw();
    }
  } catch (x) { fail(x); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'noteJot' && f.id !== 'sendForm') return;
  e.preventDefault(); const btn = f.querySelector('button:not([type="button"])'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'noteJot') {
      const text = $('jot').value.trim(); if (!text) return;
      await hub.add('notes', { id: newId('n'), date: todayIso(), topic: '', note: text });
      notesUi.tab = 'inbox'; drawNav(); draw(); $('jot').focus();
    } else {
      const n = (hub.rows.notes || []).find(x => x.row_id === notesUi.sending); if (!n) return;
      const p = readEventForm(f); if (!p.title || !p.date) return;
      await hub.need(['plan']); await hub.add('plan', p);
      await sortNote(n, { status: 'sent', kept_as: null, sent_to: 'calendar:' + p.id }, 'Calendar, ' + fmt(p.date, { day: 'numeric', month: 'short' }));
    }
  } catch (x) { fail(x); } finally { if (btn) btn.disabled = false; }
});
