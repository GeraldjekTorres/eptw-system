/* New permit: 5-step dynamic wizard */
const STEPS = [
  ['General Information', 'Work, location and people', 'file'],
  ['Special Activities', 'What applies to this job', 'hardhat'],
  ['Additional Permits', 'Conditional forms', 'form'],
  ['Documents', 'Required attachments', 'paperclip'],
  ['Review & Submit', 'Check everything', 'checkCircle']
];
let wizStep = 0;
let showErrors = false;

function blankDraft() {
  return { editing: null, title: '', scope: '', building: '', floor: '', zone: '', asset: '', supervisor: '', personnel: [], start: '', end: '', from: '08:00', to: '17:00', activities: [], forms: {}, docs: {} };
}
const draft = () => (App.db.draft ||= blankDraft());
const selectedActs = (d) => d.activities.map(actById).filter(Boolean);
const requiredDocs = (d) => [...App.db.generalDocs, ...selectedActs(d).flatMap(a => a.docs)];
const filled = (v) => Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== '';

function problems(d) {
  const out = [[], [], [], [], []];
  [['title', 'Work title'], ['scope', 'Scope of work'], ['building', 'Building'], ['floor', 'Floor'], ['zone', 'Zone'], ['supervisor', 'Supervisor'], ['start', 'Start date'], ['end', 'End date'], ['from', 'Daily start time'], ['to', 'Daily end time']]
    .forEach(([k, l]) => { if (!filled(d[k])) out[0].push(l); });
  if (!d.personnel.length) out[0].push('Authorized personnel');
  if (d.start && d.end && d.end < d.start) out[0].push('End date must not be before the start date');
  if (d.from && d.to && d.to <= d.from) out[0].push('Daily end time must be after the start time');
  selectedActs(d).forEach(a => a.fields.forEach(f => {
    if (f.required && !filled(d.forms[a.id]?.[f.id])) out[2].push(`${a.permit}: ${f.label}`);
  }));
  requiredDocs(d).forEach(n => { if (!d.docs[n]) out[3].push(n); });
  return out;
}

const inp = (d, key, label, type = 'text', ph = '', cls = '') => `
  <label class="field ${cls} ${showErrors && !filled(d[key]) ? 'invalid' : ''}"><span>${label} <i>*</i></span>
    <input type="${type}" data-input="wiz" data-key="${key}" value="${esc(d[key])}" placeholder="${ph}"></label>`;

function stepGeneral(d) {
  const people = App.db.users.filter(u => u.status === 'Active');
  return `<div class="form-grid">
    ${inp(d, 'title', 'Project / work title', 'text', 'e.g. Pipe support welding at cooling tower', 'span-2')}
    <label class="field span-2 ${showErrors && !filled(d.scope) ? 'invalid' : ''}"><span>Scope of work <i>*</i></span>
      <textarea rows="3" data-input="wiz" data-key="scope" placeholder="Describe the work to be done">${esc(d.scope)}</textarea></label>
    <div class="form-section span-2">${icon('pin', 15)}Exact site location</div>
    <label class="field ${showErrors && !d.building ? 'invalid' : ''}"><span>Building <i>*</i></span>
      <select data-change="wiz" data-key="building"><option value="">Select building</option>${App.db.locations.map(l => `<option ${d.building === l.building ? 'selected' : ''}>${esc(l.building)}</option>`).join('')}</select></label>
    ${inp(d, 'floor', 'Floor', 'text', 'e.g. 2F')}
    ${inp(d, 'zone', 'Zone', 'text', 'e.g. Zone U-2')}
    <label class="field"><span>Asset tag</span><input data-input="wiz" data-key="asset" value="${esc(d.asset)}" placeholder="Optional"></label>
    <div class="form-section span-2">${icon('users', 15)}People</div>
    <label class="field"><span>Requester</span><input value="${esc(App.me().name)}" disabled></label>
    <label class="field ${showErrors && !d.supervisor ? 'invalid' : ''}"><span>Assigned supervisor <i>*</i></span>
      <select data-change="wiz" data-key="supervisor"><option value="">Select supervisor</option>${people.map(u => `<option value="${u.id}" ${d.supervisor === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
    <div class="field span-2 ${showErrors && !d.personnel.length ? 'invalid' : ''}"><span>Authorized personnel <i>*</i></span>
      <div class="people">${people.map(u => `<button type="button" class="person-chip ${d.personnel.includes(u.id) ? 'on' : ''}" data-action="togglePerson" data-id="${u.id}">${avatar(u.id, 20)}${esc(u.name)}${d.personnel.includes(u.id) ? icon('check', 13) : icon('plus', 13)}</button>`).join('')}</div></div>
    <div class="form-section span-2">${icon('calendar', 15)}Schedule</div>
    ${inp(d, 'start', 'Start date', 'date')}
    ${inp(d, 'end', 'End date', 'date')}
    ${inp(d, 'from', 'Daily start time', 'time')}
    ${inp(d, 'to', 'Daily end time', 'time')}
  </div>`;
}

function stepActivities(d) {
  return `<p class="muted">Select all that apply. Each one adds its own linked permit and documents.</p>
    <div class="act-grid">${App.db.activities.filter(a => a.enabled).map(a => `
      <button type="button" class="act-card ${d.activities.includes(a.id) ? 'on' : ''}" style="--c:${esc(a.color)}" data-action="toggleAct" data-id="${a.id}" aria-pressed="${d.activities.includes(a.id)}">
        <span class="act-ico">${icon(a.icon, 22)}</span>
        <span class="act-check">${icon('check', 13)}</span>
        <strong>${esc(a.name)}</strong><span>${esc(a.desc)}</span>
        <small>${icon('link', 12)}${esc(a.permit)}</small>
      </button>`).join('')}</div>
    ${!d.activities.length ? `<div class="callout">${icon('info', 16)}<span>No special activity selected. Only the General PTW will be filed, subject to hazard assessment and reviewer validation.</span></div>` : ''}`;
}

function dynField(a, f, val) {
  const bad = showErrors && f.required && !filled(val);
  const attrs = `data-act="${a.id}" data-field="${f.id}"`;
  let control;
  if (f.type === 'textarea') control = `<textarea rows="3" data-input="dyn" ${attrs}>${esc(val)}</textarea>`;
  else if (f.type === 'select') control = `<select data-change="dyn" ${attrs}><option value="">Select…</option>${(f.options || []).map(o => `<option ${val === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (f.type === 'checklist') control = `<div class="checks">${(f.options || []).map(o => `<label class="check boxed"><input type="checkbox" data-change="dynCheck" ${attrs} value="${esc(o)}" ${(val || []).includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
  else control = `<input type="${['number', 'date'].includes(f.type) ? f.type : 'text'}" data-input="dyn" ${attrs} value="${esc(val)}">`;
  const tag = f.type === 'checklist' ? 'div' : 'label';
  return `<${tag} class="field ${['textarea', 'checklist'].includes(f.type) ? 'span-2' : ''} ${bad ? 'invalid' : ''}"><span>${esc(f.label)} ${f.required ? '<i>*</i>' : ''}</span>${control}</${tag}>`;
}

function stepForms(d) {
  if (!d.activities.length) return empty('checkCircle', 'No additional permits needed', 'Only the General PTW applies to this application.');
  return `<div class="callout">${icon('link', 16)}<span>Location, schedule and personnel are inherited from the General PTW. Sample fields only, pending validation by OSH and Engineering.</span></div>
    ${selectedActs(d).map(a => `<div class="subpermit" style="--c:${esc(a.color)}">
      <div class="subpermit-head"><span class="act-ico sm">${icon(a.icon, 17)}</span><div><strong>${esc(a.permit)}</strong><span>${esc(d.building || 'Location not set')} · ${fmtDate(d.start)} to ${fmtDate(d.end)} · ${d.personnel.length} personnel</span></div></div>
      <div class="form-grid">${a.fields.map(f => dynField(a, f, d.forms[a.id]?.[f.id])).join('')}</div>
    </div>`).join('')}`;
}

function stepDocs(d) {
  return `<p class="muted">Attach each required file. In this prototype only the file name is kept, nothing is uploaded.</p>
    <div class="doc-list">${requiredDocs(d).map(name => {
      const f = d.docs[name];
      return `<div class="doc ${f ? 'ok' : showErrors ? 'invalid' : ''}">
        <span class="doc-ico">${icon(f ? 'checkCircle' : 'file', 18)}</span>
        <div><strong>${esc(name)}</strong><span>${f ? `${esc(f.name)} · ${esc(f.size)}` : 'Required · PDF, DOCX or image'}</span></div>
        ${f ? `<button class="icon-btn" data-action="removeDoc" data-name="${esc(name)}" aria-label="Remove file">${icon('trash', 15)}</button>`
            : `<label class="btn">${icon('upload', 14)}Upload<input type="file" hidden data-change="upload" data-name="${esc(name)}" accept=".pdf,.doc,.docx,image/*"></label>`}
      </div>`;
    }).join('')}</div>`;
}

function stepReview(d) {
  const issues = problems(d);
  const total = issues.flat().length;
  const acts = selectedActs(d);
  const permitLine = (name, ico, color, missing, step) => `<div class="doc ${missing ? '' : 'ok'}">
    <span class="doc-ico" style="color:${color}">${icon(ico, 18)}</span><div><strong>${esc(name)}</strong><span>${missing ? `${missing} item(s) missing` : 'Complete'}</span></div>
    <button class="btn ghost" data-action="goStep" data-step="${step}">${icon('edit', 14)}Edit</button></div>`;
  return `${total ? `<div class="callout warn">${icon('alert', 16)}<div><strong>${total} item(s) still needed before you can submit</strong><ul>${issues.flat().map(i => `<li>${esc(i)}</li>`).join('')}</ul></div></div>`
      : `<div class="callout ok">${icon('checkCircle', 16)}<span><strong>Ready to submit.</strong> All required information and documents are complete.</span></div>`}
    <h3>Permits in this application</h3>
    <div class="doc-list">${permitLine('General Permit to Work', 'file', '#2563EB', issues[0].length, 0)}
      ${acts.map(a => permitLine(a.permit, a.icon, esc(a.color), issues[2].filter(i => i.startsWith(a.permit + ':')).length, 2)).join('')}</div>
    <h3>Summary</h3>
    <dl class="props wide">
      <div><dt>Work title</dt><dd>${esc(d.title) || '—'}</dd></div>
      <div><dt>Location</dt><dd>${esc([d.building, d.floor, d.zone, d.asset].filter(Boolean).join(' · ')) || '—'}</dd></div>
      <div><dt>Schedule</dt><dd>${fmtDate(d.start)} to ${fmtDate(d.end)}, ${esc(d.from)} – ${esc(d.to)}</dd></div>
      <div><dt>Supervisor</dt><dd>${d.supervisor ? esc(userById(d.supervisor).name) : '—'}</dd></div>
      <div><dt>Personnel</dt><dd>${d.personnel.length ? avatarStack(d.personnel) : '—'} ${d.personnel.length || ''}</dd></div>
      <div><dt>Attachments</dt><dd>${requiredDocs(d).filter(n => d.docs[n]).length} of ${requiredDocs(d).length}</dd></div>
    </dl>
    <h3>Approval route</h3>
    <div class="route">${App.db.workflow.map((s, i) => `<span class="chip">${i + 1}. ${esc(s.name)}</span>`).join(icon('arrowRight', 13))}</div>`;
}

function sidePanel(d) {
  const acts = selectedActs(d);
  return `<aside class="wiz-side">
    <div class="card"><div class="card-head"><h2>Required permits</h2><span class="count">${1 + acts.length}</span></div><div class="card-body">
      <div class="linked">
        <div class="linked-item parent"><span class="act-ico sm" style="--c:#2563EB">${icon('file', 15)}</span><div><strong>General PTW</strong><span>Parent permit</span></div></div>
        ${acts.map(a => `<div class="linked-item child"><span class="act-ico sm" style="--c:${esc(a.color)}">${icon(a.icon, 15)}</span><div><strong>${esc(a.permit)}</strong><span>Linked · -${esc(a.code)}</span></div></div>`).join('')}
      </div></div></div>
    <button class="btn block" data-action="autofill">${icon('sparkles', 15)}Fill with sample data</button>
    <button class="btn ghost block" data-action="discardDraft">${icon('trash', 15)}Discard draft</button>
  </aside>`;
}

App.route('new', {
  title: 'New Permit',
  render: () => {
    const d = draft();
    const issues = problems(d);
    const body = [stepGeneral, stepActivities, stepForms, stepDocs, stepReview][wizStep](d);
    return `${pageHead(d.editing ? `Revise ${d.editing}` : 'New General Permit to Work', 'Your progress is saved automatically in this browser.')}
      <ol class="stepper">${STEPS.map(([name, sub], i) => {
        const complete = i < wizStep && !issues[i].length;
        return `<li class="${i === wizStep ? 'now' : complete ? 'done' : ''}"><button data-action="goStep" data-step="${i}"><span class="dot">${complete ? icon('check', 14) : i + 1}</span><span><strong>${name}</strong><small>${sub}</small></span></button></li>`;
      }).join('')}</ol>
      <div class="wiz">
        <section class="card"><div class="card-head"><h2>${icon(STEPS[wizStep][2], 17)}${STEPS[wizStep][0]}</h2><span class="muted small">Step ${wizStep + 1} of 5</span></div>
          <div class="card-body">${body}</div>
          <div class="wiz-foot">
            <button class="btn" data-action="goStep" data-step="${wizStep - 1}" ${wizStep === 0 ? 'disabled' : ''}>${icon('arrowLeft', 15)}Back</button>
            ${wizStep < 4 ? `<button class="btn primary" data-action="goStep" data-step="${wizStep + 1}">Continue ${icon('arrowRight', 15)}</button>`
              : `<button class="btn primary" data-action="submitPermit">${icon('check', 15)}Submit application</button>`}
          </div></section>
        ${sidePanel(d)}
      </div>`;
  }
});

App.actions.newPermit = () => {
  if (App.db.draft?.editing) App.db.draft = null;
  wizStep = 0; showErrors = false; App.go('new');
};
App.actions.goStep = (el) => {
  wizStep = Math.max(0, Math.min(4, +el.dataset.step));
  if (wizStep === 4) showErrors = true;
  App.render();
  document.querySelector('.content').scrollTop = 0;
};
App.inputs.wiz = (el) => { draft()[el.dataset.key] = el.value; el.closest('.field').classList.remove('invalid'); App.save(); };
App.inputs.dyn = (el) => {
  const d = draft();
  (d.forms[el.dataset.act] ||= {})[el.dataset.field] = el.value;
  el.closest('.field').classList.remove('invalid'); App.save();
};
App.inputs.dynCheck = (el) => {
  const d = draft();
  const form = (d.forms[el.dataset.act] ||= {});
  const set = new Set(form[el.dataset.field] || []);
  el.checked ? set.add(el.value) : set.delete(el.value);
  form[el.dataset.field] = [...set];
  el.closest('.field').classList.remove('invalid'); App.save();
};
const toggle = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
App.actions.togglePerson = (el) => { const d = draft(); d.personnel = toggle(d.personnel, el.dataset.id); App.save(); App.render(); };
App.actions.toggleAct = (el) => { const d = draft(); d.activities = toggle(d.activities, el.dataset.id); App.save(); App.render(); };
App.inputs.upload = (el) => {
  const f = el.files[0];
  if (!f) return;
  draft().docs[el.dataset.name] = { name: f.name, size: `${Math.max(1, Math.round(f.size / 1024))} KB` };
  App.save(); App.render(); toast('File attached');
};
App.actions.removeDoc = (el) => { delete draft().docs[el.dataset.name]; App.save(); App.render(); };
App.actions.discardDraft = () => { App.db.draft = null; wizStep = 0; showErrors = false; App.save(); App.render(); toast('Draft discarded', 'info'); };

App.actions.autofill = () => {
  const d = draft();
  const day = (n) => { const x = new Date(Date.now() + n * 864e5); return x.toISOString().slice(0, 10); };
  if (!d.activities.length) d.activities = ['hot', 'height'].filter(id => actById(id)?.enabled);
  Object.assign(d, {
    title: d.title || 'Pipe support welding at cooling tower',
    scope: d.scope || 'Replace corroded pipe supports at the cooling tower, including cutting, welding and repainting.',
    building: d.building || 'Utility Yard', floor: d.floor || 'Ground', zone: d.zone || 'Zone U-2',
    supervisor: d.supervisor || 'u2', personnel: d.personnel.length ? d.personnel : ['u2', 'u9', 'u11'],
    start: d.start || day(3), end: d.end || day(5)
  });
  selectedActs(d).forEach(a => a.fields.forEach(f => {
    const form = (d.forms[a.id] ||= {});
    if (filled(form[f.id])) return;
    form[f.id] = f.type === 'checklist' ? (f.options || []).slice(0, 2) : f.type === 'select' ? (f.options || [''])[0] : f.type === 'number' ? '6' : f.type === 'date' ? d.start : `Sample ${f.label.toLowerCase()}`;
  }));
  requiredDocs(d).forEach(n => d.docs[n] ||= { name: n.replace(/[^a-z0-9]+/gi, '_') + '.pdf', size: '240 KB' });
  App.save(); App.render(); toast('Sample data filled in');
};

App.actions.submitPermit = () => {
  const d = draft();
  const issues = problems(d);
  if (issues.flat().length) { showErrors = true; App.render(); toast('Complete all required items first', 'error'); return; }
  const { editing, ...data } = d;
  const forms = Object.fromEntries(d.activities.map(a => [a, d.forms[a] || {}]));
  const flow = App.db.workflow.map(s => ({ ...s }));
  let p = editing && permitById(editing);
  if (p) {
    if (p.status !== 'draft') p.revision += 1;
    Object.assign(p, data, { forms, flow, status: 'submitted', stage: 0 });
  } else {
    const next = Math.max(0, ...App.db.permits.map(x => +x.id.split('-')[2])) + 1;
    p = { ...data, forms, flow, id: `PTW-2026-${String(next).padStart(4, '0')}`, requester: App.me().id, status: 'submitted', stage: 0, revision: 1, history: [] };
    App.db.permits.unshift(p);
  }
  // snapshot of the form definitions used for this submission
  p.formDefs = selectedActs(d).map(a => JSON.parse(JSON.stringify(a)));
  p.history.push({ action: 'submitted', by: App.me().id, at: nowISO(), comment: '', rev: p.revision });
  audit('Submitted application', p.id);
  notify(`${p.id} submitted`, `Now with ${flow[0].name}.`, p.id, 'checkCircle');
  App.db.draft = null; wizStep = 0; showErrors = false;
  App.save(); App.go('permit/' + p.id); toast(`${p.id} submitted for approval`);
};
