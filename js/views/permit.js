/* Permit details, review actions, lifecycle, printable permit */
let permitTab = 'overview';
let permitTabFor = null;

const defsFor = (p) => p.activities.map(id => (p.formDefs || []).find(a => a.id === id) || actById(id)).filter(Boolean);
const docsFor = (p) => [...App.db.generalDocs, ...defsFor(p).flatMap(a => a.docs)];
const showValue = (v) => Array.isArray(v) ? v.map(x => `<span class="chip">${icon('check', 12)}${esc(x)}</span>`).join(' ') : esc(v) || '—';

function tabOverview(p) {
  return `<h3>Scope of work</h3><p>${esc(p.scope)}</p>
    <h3>Authorized personnel</h3>
    <div class="people">${p.personnel.map(id => `<span class="person-chip static">${avatar(id, 20)}${esc(userById(id).name)}</span>`).join('')}</div>`;
}
function tabLinked(p) {
  const defs = defsFor(p);
  if (!defs.length) return empty('file', 'General PTW only', 'No special activities were declared for this application.');
  return defs.map(a => `<div class="subpermit" style="--c:${esc(a.color)}">
    <div class="subpermit-head"><span class="act-ico sm">${icon(a.icon, 17)}</span><div><strong>${esc(a.permit)}</strong><span class="mono">${p.id}-${esc(a.code)}</span></div>${badge(p.status)}</div>
    <dl class="props wide">${a.fields.map(f => `<div><dt>${esc(f.label)}</dt><dd>${showValue(p.forms[a.id]?.[f.id])}</dd></div>`).join('')}</dl>
  </div>`).join('');
}
function tabDocs(p) {
  return `<div class="doc-list">${docsFor(p).map(n => {
    const f = p.docs[n];
    return `<div class="doc ${f ? 'ok' : ''}"><span class="doc-ico">${icon(f ? 'file' : 'alert', 18)}</span>
      <div><strong>${esc(n)}</strong><span>${f ? `${esc(f.name)} · ${esc(f.size)}` : 'Not attached'}</span></div>
      ${f ? `<button class="btn" data-action="previewDoc" data-id="${p.id}" data-name="${esc(n)}">${icon('eye', 14)}Preview</button>` : ''}</div>`;
  }).join('')}</div>`;
}
const HIST = {
  submitted: ['upload', 'submitted the application', '#6366F1'],
  approved: ['check', 'approved', '#10B981'],
  returned: ['undo', 'returned for revision', '#F97316'],
  rejected: ['x', 'rejected', '#EF4444'],
  hold: ['pause', 'put on hold', '#A855F7'],
  resumed: ['play', 'resumed', '#2563EB'],
  activated: ['play', 'authorized and activated the work', '#10B981'],
  suspended: ['pause', 'suspended the work', '#E11D48'],
  extended: ['calendar', 'extended the permit', '#2563EB'],
  completed: ['checkCircle', 'marked the work completed', '#0D9488'],
  closed: ['lock', 'closed the permit', '#64748B'],
  cancelled: ['x', 'cancelled the application', '#94A3B8']
};
function tabTimeline(p) {
  if (!p.history.length) return empty('history', 'No activity yet', 'The timeline starts once the permit is submitted.');
  return `<ol class="timeline">${[...p.history].reverse().map(h => {
    const [ico, text, color] = HIST[h.action] || HIST.submitted;
    return `<li><span class="t-dot" style="--c:${color}">${icon(ico, 13)}</span><div>
      <p><strong>${esc(userById(h.by).name)}</strong> ${text}${h.stage ? ` · <span class="muted">${esc(h.stage)}</span>` : ''}</p>
      <span class="muted small">${fmtDateTime(h.at)} · Revision ${h.rev}</span>
      ${h.comment ? `<blockquote>${esc(h.comment)}</blockquote>` : ''}</div></li>`;
  }).join('')}</ol>`;
}

function actionsFor(p) {
  const b = (action, label, ico, cls = '') => `<button class="btn ${cls}" data-action="${action}" data-id="${p.id}">${icon(ico, 15)}${label}</button>`;
  const decide = (kind, label, ico, cls = '') => `<button class="btn ${cls}" data-action="decide" data-kind="${kind}" data-id="${p.id}">${icon(ico, 15)}${label}</button>`;
  const owner = App.role === 'requester' && p.requester === App.me().id;
  if (owner) {
    if (p.status === 'draft') return b('revise', 'Continue draft', 'edit', 'primary');
    if (p.status === 'returned') return b('revise', 'Revise and resubmit', 'edit', 'primary') + decide('cancelled', 'Cancel', 'x');
    if (['submitted', 'review'].includes(p.status)) return decide('cancelled', 'Cancel application', 'x');
    if (p.status === 'active') return decide('completed', 'Mark work completed', 'checkCircle', 'primary') + decide('extended', 'Request extension', 'calendar');
  }
  if (App.role === 'approver') {
    if (['submitted', 'review'].includes(p.status)) {
      const last = p.stage === p.flow.length - 1;
      return decide('approved', last ? 'Grant clearance' : 'Approve', 'check', 'success') + decide('returned', 'Return', 'undo') + decide('hold', 'Hold', 'pause') + decide('rejected', 'Reject', 'x', 'danger');
    }
    if (p.status === 'hold') return decide('resumed', 'Resume review', 'play', 'primary') + decide('rejected', 'Reject', 'x', 'danger');
    if (p.status === 'approved') return b('activate', 'Safety checks & activate', 'shieldCheck', 'success');
    if (p.status === 'active') return decide('completed', 'Complete', 'checkCircle', 'primary') + decide('extended', 'Extend', 'calendar') + decide('suspended', 'Emergency suspend', 'pause', 'danger');
    if (p.status === 'suspended') return b('activate', 'Re-check & resume work', 'shieldCheck', 'success');
    if (p.status === 'completed') return decide('closed', 'Close permit', 'lock', 'primary');
  }
  return '';
}

App.route('permit', {
  title: (id) => id || 'Permit',
  render: (id) => {
    const p = permitById(id);
    if (!p) return `<div class="card">${empty('search', 'Permit not found', 'It may have been removed by a data reset.', '<button class="btn" data-go="dashboard">Back to dashboard</button>')}</div>`;
    if (permitTabFor !== id) { permitTabFor = id; permitTab = 'overview'; }
    const tabs = [['overview', 'Overview'], ['linked', `Linked permits · ${p.activities.length}`], ['docs', 'Documents'], ['timeline', 'Timeline']];
    const render = { overview: tabOverview, linked: tabLinked, docs: tabDocs, timeline: tabTimeline }[permitTab];
    const lastNote = [...p.history].reverse().find(h => h.comment && ['returned', 'rejected', 'hold', 'suspended'].includes(h.action));
    const conflicts = App.db.permits.filter(x => x.id !== p.id && x.building === p.building && ['active', 'approved', 'review'].includes(x.status) && x.start <= p.end && x.end >= p.start);
    const waiting = ['submitted', 'review'].includes(p.status);
    return `<div class="permit-head">
        <button class="btn ghost sm" data-action="back">${icon('arrowLeft', 14)}Back</button>
        <div class="permit-title"><span class="mono muted">${p.id}</span>${badge(p.status)}${p.revision > 1 ? `<span class="chip">Rev ${p.revision}</span>` : ''}</div>
        <h1>${esc(p.title)}</h1>
        <div class="head-actions">${actionsFor(p)}<button class="btn print-btn" data-go="print/${p.id}" aria-label="Printable permit">${icon('print', 15)}<span>Printable permit</span></button></div>
      </div>
      ${lastNote && ['returned', 'rejected', 'hold', 'suspended'].includes(p.status) ? `<div class="callout warn">${icon('alert', 16)}<span><strong>${STATUS[p.status].label}:</strong> ${esc(lastNote.comment)}</span></div>` : ''}
      ${p.status === 'approved' ? `<div class="callout">${icon('info', 16)}<span>Site access is cleared, but work <strong>cannot start</strong> until pre-work safety checks are done and the permit is activated.</span></div>` : ''}
      <div class="detail">
        <div>
          <section class="card"><div class="card-head"><h2>Approval progress</h2>${waiting ? `<span class="muted small">Waiting for ${esc(p.flow[p.stage].name)}</span>` : ''}</div><div class="card-body">${approvalStepper(p)}</div></section>
          <section class="card"><div class="tabs bordered">${tabs.map(([k, l]) => `<button class="tab ${permitTab === k ? 'active' : ''}" data-action="permitTab" data-tab="${k}">${l}</button>`).join('')}</div><div class="card-body">${render(p)}</div></section>
        </div>
        <aside>
          <section class="card"><div class="card-head"><h2>Properties</h2></div><div class="card-body"><dl class="props">
            <div><dt>Status</dt><dd>${statusGlyph(p.status)} ${STATUS[p.status].label}</dd></div>
            <div><dt>Requester</dt><dd>${avatar(p.requester, 20)} ${esc(userById(p.requester).name)}</dd></div>
            <div><dt>Supervisor</dt><dd>${avatar(p.supervisor, 20)} ${esc(userById(p.supervisor).name)}</dd></div>
            <div><dt>Team</dt><dd>${avatarStack(p.personnel, 20)}</dd></div>
            <div><dt>Building</dt><dd>${esc(p.building)}</dd></div>
            <div><dt>Area</dt><dd>${esc([p.floor, p.zone, p.asset].filter(Boolean).join(' · '))}</dd></div>
            <div><dt>Dates</dt><dd>${fmtDate(p.start)} → ${fmtDate(p.end)}</dd></div>
            <div><dt>Hours</dt><dd>${esc(p.from)} – ${esc(p.to)}</dd></div>
          </dl></div></section>
          <section class="card"><div class="card-head"><h2>Linked permits</h2></div><div class="card-body"><div class="linked">
            <div class="linked-item parent"><span class="act-ico sm" style="--c:#2563EB">${icon('file', 15)}</span><div><strong>General PTW</strong><span class="mono">${p.id}</span></div>${statusGlyph(p.status)}</div>
            ${defsFor(p).map(a => `<div class="linked-item child"><span class="act-ico sm" style="--c:${esc(a.color)}">${icon(a.icon, 15)}</span><div><strong>${esc(a.name)}</strong><span class="mono">${p.id}-${esc(a.code)}</span></div>${statusGlyph(p.status)}</div>`).join('')}
          </div></div></section>
          ${conflicts.length && !['closed', 'completed', 'rejected', 'cancelled'].includes(p.status) ? `<section class="card alert-card"><div class="card-head"><h2>${icon('alert', 15)}Possible location conflict</h2></div><div class="card-body">
            <p class="muted small">Other work in the same building on overlapping dates. A reviewer must judge whether it is safe.</p>
            ${conflicts.map(c => `<button class="conflict" data-go="permit/${c.id}">${statusGlyph(c.status)}<span class="mono">${c.id}</span><span>${esc(c.title)}</span></button>`).join('')}</div></section>` : ''}
        </aside>
      </div>`;
  }
});
App.actions.permitTab = (el) => { permitTab = el.dataset.tab; App.render(); };
App.actions.back = () => history.length > 1 ? history.back() : App.go('dashboard');

App.actions.previewDoc = (el) => {
  const p = permitById(el.dataset.id), name = el.dataset.name;
  modal(p.docs[name].name, `<div class="paper"><h4>${esc(name)}</h4><p class="muted">${p.id} · ${esc(p.title)}</p>
    ${[92, 100, 85, 96, 60, 0, 100, 88, 94, 72].map(w => `<div class="skeleton" style="width:${w}%"></div>`).join('')}
    <p class="muted small center">Mock preview. No real file content in this prototype.</p></div>`, '', true);
};

const DECISION = {
  approved:  ['Approve this stage', 'Approve', 'success', false],
  returned:  ['Return for revision', 'Return', 'primary', true],
  rejected:  ['Reject application', 'Reject', 'danger', true],
  hold:      ['Put on hold', 'Hold', 'primary', true],
  resumed:   ['Resume review', 'Resume', 'primary', false],
  suspended: ['Emergency suspension', 'Suspend work', 'danger', true],
  extended:  ['Extend permit', 'Extend', 'primary', true],
  completed: ['Mark work completed', 'Complete', 'primary', false],
  closed:    ['Close permit', 'Close permit', 'primary', false],
  cancelled: ['Cancel application', 'Cancel application', 'danger', true]
};
App.actions.decide = (el) => {
  const { kind, id } = el.dataset;
  const p = permitById(id);
  const [title, label, cls, needsReason] = DECISION[kind];
  modal(title, `<form data-submit="confirmDecision" data-kind="${kind}" data-id="${id}" id="decision-form">
      <p class="muted">${id} · ${esc(p.title)}${kind === 'approved' ? `<br>Stage: <strong>${esc(p.flow[p.stage].name)}</strong>` : ''}</p>
      ${kind === 'extended' ? `<label class="field"><span>New end date <i>*</i></span><input type="date" name="end" min="${p.end}" value="${p.end}" required></label>` : ''}
      <label class="field"><span>${needsReason ? 'Reason <i>*</i>' : 'Comment (optional)'}</span><textarea name="comment" rows="3" ${needsReason ? 'required' : ''}></textarea></label>
    </form>`,
    `<button class="btn ghost" data-action="closeOverlay">Back</button><button class="btn ${cls}" type="submit" form="decision-form">${label}</button>`);
};
App.actions.confirmDecision = (form) => {
  const { kind, id } = form.dataset;
  const p = permitById(id);
  const comment = form.elements.comment.value.trim();
  if (DECISION[kind][3] && !comment) { toast('A reason is required', 'error'); return; }
  const inReview = ['approved', 'returned', 'rejected', 'hold', 'resumed'].includes(kind);
  const stageName = inReview ? p.flow[p.stage]?.name : undefined;
  if (kind === 'approved') {
    p.stage += 1;
    p.status = p.stage >= p.flow.length ? 'approved' : 'review';
  } else if (kind === 'resumed') p.status = 'review';
  else if (kind === 'extended') p.end = form.elements.end.value;
  else p.status = kind;
  p.history.push({ action: kind, stage: stageName, by: App.me().id, at: nowISO(), comment, rev: p.revision });
  audit(`${HIST[kind][1][0].toUpperCase()}${HIST[kind][1].slice(1)}`, id);
  notify(`${id}: ${STATUS[p.status].label}`, `${App.me().name} ${HIST[kind][1]}.`, id, HIST[kind][0]);
  App.save(); closeOverlay(); App.render(); toast(`${id} updated: ${STATUS[p.status].label}`);
};

App.actions.activate = (el) => {
  const id = el.dataset.id;
  modal('Pre-work safety checks', `<p class="muted">Confirm every item before work is authorized.</p>
    <form data-submit="confirmActivate" data-id="${id}" id="check-form">
      <div class="checks column">${PRECHECKS.map(c => `<label class="check boxed"><input type="checkbox" required> ${c}</label>`).join('')}</div>
    </form>`,
    `<button class="btn ghost" data-action="closeOverlay">Back</button><button class="btn success" type="submit" form="check-form">${icon('play', 14)}Authorize work</button>`);
};
App.actions.confirmActivate = (form) => {
  if ([...form.querySelectorAll('input')].some(i => !i.checked)) { toast('Complete all safety checks', 'error'); return; }
  const p = permitById(form.dataset.id);
  p.status = 'active';
  p.history.push({ action: 'activated', by: App.me().id, at: nowISO(), comment: 'All pre-work safety checks confirmed.', rev: p.revision });
  audit('Activated permit', p.id);
  App.save(); closeOverlay(); App.render(); toast(`${p.id} is now active`);
};

App.actions.revise = (el) => {
  const p = permitById(el.dataset.id);
  const d = blankDraft();
  Object.keys(d).forEach(k => { if (p[k] !== undefined) d[k] = JSON.parse(JSON.stringify(p[k])); });
  d.editing = p.id;
  App.db.draft = d; wizStep = 0; showErrors = false; App.save(); App.go('new');
};

/* Decorative QR-like pattern (not scannable, prototype only) */
function mockQR(text, size = 132) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const N = 21, cells = [];
  const finder = (x, y) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([fx, fy]) => x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    h = Math.imul(h ^ (x * 31 + y), 16777619);
    if (!finder(x, y) && ((h >>> 13) & 1)) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
  }
  const eye = (x, y) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z" fill-rule="evenodd"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
  return `<svg class="qr" width="${size}" height="${size}" viewBox="-1 -1 ${N + 2} ${N + 2}" role="img" aria-label="Sample QR code"><rect x="-1" y="-1" width="${N + 2}" height="${N + 2}" fill="#fff"/><g fill="#0F172A">${cells.join('')}${eye(0, 0)}${eye(N - 7, 0)}${eye(0, N - 7)}</g></svg>`;
}

App.route('print', {
  title: 'Printable permit', bare: true,
  render: (id) => {
    const p = permitById(id);
    if (!p) return `<p>Permit not found. <a href="${App.url('dashboard')}">Back</a></p>`;
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    const authorized = p.status === 'active';
    return `<div class="print-page">
      <div class="print-bar"><button class="btn" data-go="permit/${p.id}">${icon('arrowLeft', 15)}Back</button><button class="btn primary" data-action="doPrint">${icon('print', 15)}Print / Save as PDF</button></div>
      <article class="sheet">
        <header><div>${brandMark(60)}<div><strong>Permit to Work</strong><span>${p.id} · Revision ${p.revision}</span></div></div>${mockQR(p.id, 96)}</header>
        <div class="stamp ${authorized ? 'ok' : ''}">${authorized ? 'AUTHORIZED — ACTIVE' : `NOT AUTHORIZED FOR WORK — ${STATUS[p.status].label.toUpperCase()}`}</div>
        <h2>${esc(p.title)}</h2><p>${esc(p.scope)}</p>
        <table>${row('Location', esc([p.building, p.floor, p.zone, p.asset].filter(Boolean).join(' · ')))}
          ${row('Schedule', `${fmtDate(p.start)} to ${fmtDate(p.end)}, ${esc(p.from)} – ${esc(p.to)}`)}
          ${row('Requester', esc(userById(p.requester).name))}
          ${row('Supervisor', esc(userById(p.supervisor).name))}
          ${row('Personnel', p.personnel.map(i => esc(userById(i).name)).join(', '))}</table>
        <h3>Linked permits</h3>
        <table>${defsFor(p).map(a => row(`${p.id}-${esc(a.code)}`, esc(a.permit))).join('') || row('—', 'General PTW only')}</table>
        <h3>Approvals</h3>
        <table>${p.flow.map(s => {
          const h = [...p.history].reverse().find(x => x.action === 'approved' && x.stage === s.name && x.rev === p.revision);
          return row(esc(s.name), h ? `${esc(userById(h.by).name)} · ${fmtDateTime(h.at)}` : 'Pending');
        }).join('')}</table>
        <footer>Prototype document with sample data. Not a valid work permit.</footer>
      </article></div>`;
  }
});
App.actions.doPrint = () => window.print();
