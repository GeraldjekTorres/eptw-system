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
  // files can be added or replaced only until the first approver acts
  const canAttach = App.role === 'requester' && p.requester === App.me().id && p.status === 'submitted';
  return `${canAttach ? `<div class="callout">${icon('info', 16)}<span>You can still add or replace files until an approver acts on this permit. Limit: 10 MB per file.</span></div>` : ''}
  <div class="doc-list">${[...new Set([...docsFor(p), ...Object.keys(p.docs)])].map(n => {
    const f = p.docs[n];
    return `<div class="doc ${f ? 'ok' : ''}"><span class="doc-ico">${icon(f ? 'file' : 'alert', 18)}</span>
      <div><strong>${esc(n)}</strong><span>${f ? `${esc(f.name)} · ${esc(f.size)}` : 'Not attached'}</span></div>
      ${f ? `<button class="btn" data-action="openDoc" data-id="${p.id}" data-name="${esc(n)}">${icon('eye', 14)}Open</button>` : ''}
      ${canAttach ? `<label class="btn">${icon('upload', 14)}${f ? 'Replace' : 'Upload'}<input type="file" hidden data-change="attach" data-id="${p.id}" data-name="${esc(n)}" accept=".pdf,.doc,.docx,image/*"></label>` : ''}</div>`;
  }).join('')}</div>
  ${canAttach ? `<label class="btn">${icon('plus', 14)}Add another file<input type="file" hidden data-change="attach" data-id="${p.id}" accept=".pdf,.doc,.docx,image/*"></label>` : ''}`;
}
App.inputs.attach = (el) => {
  const file = el.files[0];
  if (!file) return;
  toast('Uploading…', 'info');
  act(() => Backend.attach(el.dataset.id, el.dataset.name || `Additional: ${file.name}`, file), 'File attached');
};
App.actions.openDoc = async (el) => {
  const file = permitById(el.dataset.id).docs[el.dataset.name];
  const tab = window.open('', '_blank'); // open first so the browser does not block it
  try {
    const url = await Backend.fileUrl(file.path);
    if (tab) { tab.opener = null; tab.location = url; } else location.assign(url);
  } catch (e) { tab?.close(); toast(e.message, 'error'); }
};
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
    if (p.status === 'active') return decide('completed', 'Mark work completed', 'checkCircle', 'primary');
  }
  if (App.role === 'approver') {
    const step = p.flow[p.stage];
    const myTurn = step && (App.me().role === 'Admin' || step.role === App.me().role || step.userId === App.me().id);
    if (['submitted', 'review', 'hold'].includes(p.status) && !myTurn) return `<span class="chip">${icon('clock', 12)}Waiting for ${esc(step?.name)}</span>`;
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
        <div class="head-actions">${actionsFor(p)}<button class="btn print-btn" data-go="print/${p.id}" aria-label="${isIssued(p) ? 'Certificate' : 'Printable permit'}">${icon('print', 15)}<span>${isIssued(p) ? 'Certificate' : 'Printable permit'}</span></button></div>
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
  const comment = form.elements.comment.value.trim();
  if (DECISION[kind][3] && !comment) { toast('A reason is required', 'error'); return; }
  const end = kind === 'extended' ? form.elements.end.value : null;
  act(() => Backend.decide(id, kind, comment, end), `${id} updated`, document.querySelector('[form="decision-form"]'));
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
  const { id } = form.dataset;
  act(() => Backend.decide(id, 'activated', 'All pre-work safety checks confirmed.'), `${id} is now active`, document.querySelector('[form="check-form"]'));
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

/* Once every stage has approved, the printable page becomes the certificate */
const ISSUED = {
  approved: ['APPROVED', '#2563EB', 'Cleared for site access. Work may start only after pre-work safety checks and activation.'],
  active: ['APPROVED — ACTIVE', '#059669', 'Work is authorized within the location, dates and hours stated on this permit.'],
  suspended: ['SUSPENDED', '#E11D48', 'Work under this permit is suspended. Do not continue.'],
  completed: ['WORK COMPLETED', '#0D9488', 'The work under this permit is completed. It no longer authorizes any work.'],
  closed: ['CLOSED', '#475569', 'This permit is closed. It no longer authorizes any work.']
};
const isIssued = (p) => !!ISSUED[p.status];
const approvalOf = (p, stage) => [...p.history].reverse().find(x => x.action === 'approved' && x.stage === stage && x.rev === p.revision);
const fullDateTime = (s) => new Date(s).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const fullDate = (s) => new Date(s + 'T00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function certificate(p) {
  const [label, color, note] = ISSUED[p.status];
  const rows = [
    ['Location', [p.building, p.floor, p.zone, p.asset].filter(Boolean).join(' · ')],
    ['Valid from / to', `${fullDate(p.start)} to ${fullDate(p.end)}`],
    ['Working hours', `${p.from} – ${p.to}`],
    ['Requester', userById(p.requester).name],
    ['Supervisor', userById(p.supervisor).name],
    ['Authorized personnel', p.personnel.map(i => userById(i).name).join(', ')],
    ['Permits covered', ['General PTW', ...defsFor(p).map(a => a.permit)].join(', ')]
  ];
  return `<article class="sheet cert" style="--cert:${color}">
    ${brandMark(76)}
    <h1>Permit to Work Certificate</h1><p class="cert-no">Permit No. ${p.id} · Revision ${p.revision}</p>
    <div class="cert-stamp">${label}</div><p>${note}</p>
    <h2>${esc(p.title)}</h2>
    <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <h3>Approved by</h3>
    <div class="cert-signs">${p.flow.map(s => {
      const h = approvalOf(p, s.name);
      return h ? `<div><em>✓ APPROVED</em><strong>${esc(userById(h.by).name)}</strong><span>${esc(s.name)}</span><span>${fullDateTime(h.at)}</span></div>` : '';
    }).join('')}</div>
    <footer>Verify this permit number with Security before allowing work.</footer>
  </article>`;
}

App.route('print', {
  title: 'Printable permit', bare: true,
  render: (id) => {
    const p = permitById(id);
    if (!p) return `<p>Permit not found. <a href="${App.url('dashboard')}">Back</a></p>`;
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    const bar = `<div class="print-bar"><button class="btn" data-go="permit/${p.id}">${icon('arrowLeft', 15)}Back</button><button class="btn primary" data-action="doPrint">${icon('print', 15)}Print / Save as PDF</button></div>`;
    if (isIssued(p)) return `<div class="print-page">${bar}${certificate(p)}</div>`;
    return `<div class="print-page">${bar}
      <article class="sheet">
        <header><div>${brandMark(60)}<div><strong>Permit to Work</strong><span>${p.id} · Revision ${p.revision}</span></div></div></header>
        <div class="stamp">NOT AUTHORIZED FOR WORK — ${STATUS[p.status].label.toUpperCase()}</div>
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
          const h = approvalOf(p, s.name);
          return row(esc(s.name), h ? `${esc(userById(h.by).name)} · ${fmtDateTime(h.at)}` : 'Pending');
        }).join('')}</table>
        <footer>This is not a certificate. Approval is not yet complete.</footer>
      </article></div>`;
  }
});
App.actions.doPrint = () => window.print();
