/* Admin portal */
const ROLE_LIST = ['Requester', 'Site Supervisor', 'Project Owner', 'Area Owner', 'Engineering', 'OSH', 'Security', 'Security Guard', 'Admin', 'Auditor'];
const FIELD_TYPES = { text: 'Short text', textarea: 'Long text', number: 'Number', date: 'Date', select: 'Dropdown', checklist: 'Checklist' };
let builderAct = 'hot';
let builderField = null;

function adminDash() {
  const pending = App.db.users.filter(u => u.status === 'Pending').length;
  return `${pageHead('Admin Overview', 'Manage people, forms and approval rules.')}
    <div class="stats">
      ${statCard('Users', App.db.users.length, 'users', '#2563EB', `${pending} pending approval`, 'users')}
      ${statCard('Permits', App.db.permits.length, 'file', '#6366F1', 'All records', 'reports')}
      ${statCard('Special activities', App.db.activities.filter(a => a.enabled).length, 'hardhat', '#F97316', 'Enabled', 'activities')}
      ${statCard('Workflow stages', App.db.workflow.length, 'workflow', '#10B981', `Version ${App.db.workflowVersion}`, 'workflow')}
    </div>
    <div class="grid-2-1"><div>${card('Permit volume', areaChart())}${card('By special activity', activityBars())}</div>
    <div>${card('Audit trail', feed(8), '<button class="btn ghost sm" data-go="audit">View all</button>')}</div></div>`;
}

/* ---------- users, roles, locations ---------- */
let userFilter = 'All';
const USER_TABS = ['All', 'Pending', 'Active', 'Inactive'];
const usersShown = () => App.db.users.filter(u => userFilter === 'All' || u.status === userFilter)
  .sort((a, b) => (b.status === 'Pending') - (a.status === 'Pending'));
App.actions.userTab = (el) => { userFilter = el.dataset.tab; App.render(); };

App.route('users', {
  title: 'Users',
  render: () => `${pageHead('User Management', 'Create accounts and control who can sign in.', `<button class="btn primary" data-action="addUser">${icon('userPlus', 15)}Add user</button>`)}
    <div class="toolbar"><div class="tabs wrap">${USER_TABS.map(t => `<button class="tab ${userFilter === t ? 'active' : ''}" data-action="userTab" data-tab="${t}">${t} (${App.db.users.filter(u => t === 'All' || u.status === t).length})</button>`).join('')}</div></div>
    ${!usersShown().length ? `<div class="card">${empty('users', `No ${userFilter.toLowerCase()} users`, 'Nothing matches this filter.')}</div>` : ''}
    <div class="table-wrap" ${usersShown().length ? '' : 'hidden'}><table><thead><tr><th>Name</th><th>Department</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
    ${usersShown().map(u => `<tr>
      <td><span class="person">${avatar(u.id, 30)}<span><strong>${esc(u.name)}</strong><small>${esc(u.email)}</small></span></span></td>
      <td>${esc(u.dept)}</td>
      <td><select class="compact" data-change="userRole" data-id="${u.id}" aria-label="Role" ${u.id === App.me().id ? 'disabled' : ''}>${ROLE_LIST.map(r => `<option ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
      <td><span class="pill ${u.status === 'Active' ? 'approved' : u.status === 'Pending' ? 'returned' : 'closed'}">${u.status}</span></td>
      <td class="right">${u.status === 'Pending' ? `<button class="btn sm danger" data-action="rejectUser" data-id="${u.id}">Reject</button>` : `<button class="btn sm" data-action="resetPassword" data-id="${u.id}">Reset password</button>`} <button class="btn sm" data-action="userStatus" data-id="${u.id}" ${u.id === App.me().id ? 'disabled title="This is your account"' : ''}>${u.status === 'Pending' ? 'Approve' : u.status === 'Active' ? 'Deactivate' : 'Activate'}</button></td>
    </tr>`).join('')}</tbody></table></div>`
});
App.inputs.userRole = (el) => {
  const u = userById(el.dataset.id), role = el.value;
  el.blur();
  act(async () => { await Backend.updateUser(u.id, { role }); await Backend.log(`Changed role to ${role}`, u.name); }, 'Role updated');
};
App.actions.userStatus = (el) => {
  const u = userById(el.dataset.id);
  const status = u.status === 'Active' ? 'Inactive' : 'Active';
  act(async () => { await Backend.updateUser(u.id, { status }); await Backend.log(`Set account ${status}`, u.name); }, `${u.name} is now ${status}`, el);
};
App.actions.rejectUser = (el) => {
  const u = userById(el.dataset.id);
  act(async () => { await Backend.updateUser(u.id, { status: 'Inactive' }); await Backend.log('Rejected registration', u.name); }, `${u.name} was rejected`, el);
};
App.actions.resetPassword = (el) => {
  const u = userById(el.dataset.id);
  modal(`Reset password: ${u.name}`, `<form data-submit="confirmReset" data-id="${u.id}" id="reset-form"><label class="field"><span>New password (8 characters or more)</span><input name="password" minlength="8" autocomplete="off" required></label></form>`,
    `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="reset-form">Reset password</button>`);
};
App.actions.confirmReset = (form) => {
  const u = userById(form.dataset.id), password = form.elements.password.value;
  act(async () => { await Backend.adminUsers({ action: 'reset', id: u.id, password }); await Backend.log('Reset password', u.name); }, 'Password reset', document.querySelector('[form="reset-form"]'));
};
App.actions.addUser = () => modal('Add user', `<form data-submit="saveUser" id="user-form" class="form-grid">
  <label class="field span-2"><span>Full name</span><input name="name" required></label>
  <label class="field span-2"><span>Email or username</span><input name="email" placeholder="Leave blank to sign in with the name"></label>
  <label class="field span-2"><span>Password (8 characters or more)</span><input name="password" minlength="8" autocomplete="off" required></label>
  <label class="field"><span>Department</span><input name="dept" required></label>
  <label class="field"><span>Role</span><select name="role">${ROLE_LIST.map(r => `<option>${r}</option>`).join('')}</select></label></form>`,
  `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="user-form">Create account</button>`);
App.actions.saveUser = (form) => {
  const f = form.elements, name = f.name.value.trim();
  const body = { action: 'create', name, email: Backend.toEmail(f.email.value.trim() || name), password: f.password.value, department: f.dept.value.trim(), role: f.role.value };
  act(async () => { await Backend.adminUsers(body); await Backend.log('Created account', name); }, 'User created', document.querySelector('[form="user-form"]'));
};

App.route('roles', {
  title: 'Roles & Permissions',
  render: () => {
    const perms = ['Create permits', 'Review & approve', 'Site clearance', 'Verify entry', 'Configure system', 'View audit logs'];
    const grid = {
      'Requester': [1, 0, 0, 0, 0, 0], 'Site Supervisor': [1, 0, 0, 0, 0, 0], 'Project Owner': [0, 1, 0, 0, 0, 0], 'Area Owner': [0, 1, 0, 0, 0, 0],
      'Engineering': [0, 1, 0, 0, 0, 0], 'OSH': [0, 1, 0, 0, 0, 1], 'Security': [0, 1, 1, 1, 0, 0], 'Security Guard': [0, 0, 0, 1, 0, 0],
      'Admin': [0, 0, 0, 0, 1, 1], 'Auditor': [0, 0, 0, 0, 0, 1]
    };
    return `${pageHead('Roles & Permissions', 'Proposed access matrix, for stakeholder validation.')}
      <div class="table-wrap"><table class="matrix"><thead><tr><th>Role</th>${perms.map(p => `<th>${p}</th>`).join('')}</tr></thead>
      <tbody>${ROLE_LIST.map(r => `<tr><td><strong>${r}</strong></td>${grid[r].map(v => `<td>${v ? `<span class="yes">${icon('check', 14)}</span>` : '<span class="no"></span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
});

App.route('locations', {
  title: 'Locations',
  render: () => `${pageHead('Location Management', 'Buildings available in the permit form.', `<button class="btn primary" data-action="addLocation">${icon('plus', 15)}Add location</button>`)}
    <div class="tiles">${App.db.locations.map(l => `<div class="card tile"><span class="act-ico" style="--c:#2563EB">${icon('building', 20)}</span><h3>${esc(l.building)}</h3><p class="muted">${esc(l.floors)}</p>
      <div class="between"><span class="chip">${icon('pin', 12)}${l.zones} zones</span><span class="chip">${App.db.permits.filter(p => p.building === l.building && p.status === 'active').length} active</span></div></div>`).join('')}</div>`
});
App.actions.addLocation = () => modal('Add location', `<form data-submit="saveLocation" id="loc-form">
  <label class="field"><span>Building name</span><input name="building" required></label>
  <label class="field"><span>Floors</span><input name="floors" placeholder="Ground, 2F" required></label>
  <label class="field"><span>Number of zones</span><input name="zones" type="number" min="1" value="1" required></label></form>`,
  `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="loc-form">Add</button>`);
App.actions.saveLocation = (form) => {
  const f = form.elements;
  App.db.locations.push({ id: 'l' + Date.now(), building: f.building.value.trim(), floors: f.floors.value.trim(), zones: +f.zones.value });
  audit('Added location', f.building.value.trim()); App.save(); closeOverlay(); App.render(); toast('Location added');
};

/* ---------- activities ---------- */
const switchBtn = (on, action, data, label) => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${label}" data-action="${action}" ${data}><i></i></button>`;

App.route('activities', {
  title: 'Special Activities',
  render: () => `${pageHead('Special Activity Management', 'Each activity triggers its own linked permit.', `<button class="btn primary" data-action="addActivity">${icon('plus', 15)}New activity</button>`)}
    <div class="tiles">${App.db.activities.map(a => `<div class="card tile ${a.enabled ? '' : 'off'}">
      <div class="between"><span class="act-ico" style="--c:${esc(a.color)}">${icon(a.icon, 20)}</span>${switchBtn(a.enabled, 'toggleActivity', `data-id="${a.id}"`, 'Enable ' + esc(a.name))}</div>
      <h3>${esc(a.name)}</h3><p class="muted">${esc(a.desc)}</p>
      <div class="between"><span class="chip">${a.fields.length} fields · ${a.docs.length} docs</span><button class="btn sm" data-action="editForm" data-id="${a.id}">${icon('edit', 13)}Edit form</button></div></div>`).join('')}</div>`
});
App.actions.toggleActivity = (el) => {
  const a = actById(el.dataset.id); a.enabled = !a.enabled;
  audit(`${a.enabled ? 'Enabled' : 'Disabled'} activity`, a.name); App.save(); App.render();
};
App.actions.editForm = (el) => { builderAct = el.dataset.id; builderField = null; App.go('forms'); };
App.actions.addActivity = () => modal('New special activity', `<form data-submit="saveActivity" id="act-form">
  <label class="field"><span>Activity name</span><input name="name" placeholder="e.g. Excavation" required></label>
  <label class="field"><span>Permit code</span><input name="code" placeholder="e.g. EXC" maxlength="5" required></label>
  <label class="field"><span>Description</span><textarea name="desc" rows="2" required></textarea></label></form>`,
  `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="act-form">Create</button>`);
App.actions.saveActivity = (form) => {
  const f = form.elements, name = f.name.value.trim();
  const id = 'a' + Date.now();
  App.db.activities.push({ id, name, code: f.code.value.trim().toUpperCase(), icon: 'wrench', color: '#0D9488', enabled: true, desc: f.desc.value.trim(), permit: `${name} Permit`,
    fields: [{ id: 'f' + Date.now(), label: 'Activity description', type: 'textarea', required: true }], docs: [] });
  audit('Created activity', name); builderAct = id; builderField = null; App.save(); closeOverlay(); App.go('forms'); toast('Activity created. Add its fields here.');
};

/* ---------- form builder ---------- */
const bAct = () => actById(builderAct) || App.db.activities[0];

function previewField(f) {
  const control = f.type === 'textarea' ? '<textarea rows="2" disabled></textarea>'
    : f.type === 'select' ? `<select>${(f.options || []).map(o => `<option>${esc(o)}</option>`).join('')}</select>`
    : f.type === 'checklist' ? `<div class="checks column">${(f.options || []).map(o => `<label class="check"><input type="checkbox" disabled> ${esc(o)}</label>`).join('')}</div>`
    : `<input type="${f.type}" disabled>`;
  return `<div class="field"><span>${esc(f.label)} ${f.required ? '<i>*</i>' : ''}</span>${control}</div>`;
}

App.route('forms', {
  title: 'Form Builder',
  render: () => {
    const a = bAct();
    const sel = a.fields.find(f => f.id === builderField) || a.fields[0];
    return `${pageHead('Dynamic Form Builder', `Changes apply to new submissions. Current form version ${App.db.formVersion}.`, `<button class="btn primary" data-action="publishForm">${icon('check', 15)}Publish version</button>`)}
      <div class="tabs wrap">${App.db.activities.map(x => `<button class="tab ${x.id === a.id ? 'active' : ''}" data-action="pickAct" data-id="${x.id}">${icon(x.icon, 14)}${esc(x.name)}</button>`).join('')}</div>
      <div class="builder">
        <section class="card"><div class="card-head"><h2>Fields</h2><button class="btn sm" data-action="addField">${icon('plus', 13)}Add</button></div><div class="card-body">
          ${a.fields.map((f, i) => `<div class="field-item ${sel && f.id === sel.id ? 'active' : ''}">
            <button class="field-main" data-action="pickField" data-id="${f.id}"><strong>${esc(f.label)}</strong><span>${FIELD_TYPES[f.type]}${f.required ? ' · Required' : ''}</span></button>
            <button class="icon-btn sm" data-action="moveField" data-i="${i}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon('chevronUp', 14)}</button>
            <button class="icon-btn sm" data-action="moveField" data-i="${i}" data-dir="1" aria-label="Move down" ${i === a.fields.length - 1 ? 'disabled' : ''}>${icon('chevronDown', 14)}</button>
            <button class="icon-btn sm" data-action="deleteField" data-i="${i}" aria-label="Delete">${icon('trash', 14)}</button>
          </div>`).join('') || '<p class="muted">No fields yet.</p>'}
        </div></section>
        <section class="card"><div class="card-head"><h2>Field settings</h2></div><div class="card-body">
          ${sel ? `<label class="field"><span>Label</span><input data-change="fLabel" data-id="${sel.id}" value="${esc(sel.label)}"></label>
            <label class="field"><span>Type</span><select data-change="fType" data-id="${sel.id}">${Object.entries(FIELD_TYPES).map(([k, v]) => `<option value="${k}" ${sel.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            ${['select', 'checklist'].includes(sel.type) ? `<label class="field"><span>Options (one per line)</span><textarea rows="5" data-change="fOptions" data-id="${sel.id}">${esc((sel.options || []).join('\n'))}</textarea></label>` : ''}
            <div class="between"><span>Required field</span>${switchBtn(sel.required, 'fRequired', `data-id="${sel.id}"`, 'Required')}</div>` : '<p class="muted">Select a field.</p>'}
        </div></section>
        <section class="card preview"><div class="card-head"><h2>${icon('eye', 15)}Live preview</h2></div><div class="card-body">
          <div class="subpermit-head" style="--c:${esc(a.color)}"><span class="act-ico sm">${icon(a.icon, 17)}</span><div><strong>${esc(a.permit)}</strong></div></div>
          ${a.fields.map(previewField).join('')}
        </div></section>
      </div>`;
  }
});
const fieldOf = (id) => bAct().fields.find(f => f.id === id);
const saveRender = () => { App.save(); App.render(); };
App.actions.pickAct = (el) => { builderAct = el.dataset.id; builderField = null; App.render(); };
App.actions.pickField = (el) => { builderField = el.dataset.id; App.render(); };
App.actions.addField = () => { const id = 'f' + Date.now(); bAct().fields.push({ id, label: 'New field', type: 'text', required: false }); builderField = id; saveRender(); };
App.actions.moveField = (el) => {
  const f = bAct().fields, i = +el.dataset.i, j = i + +el.dataset.dir;
  [f[i], f[j]] = [f[j], f[i]]; saveRender();
};
App.actions.deleteField = (el) => { bAct().fields.splice(+el.dataset.i, 1); builderField = null; saveRender(); };
App.inputs.fLabel = (el) => { fieldOf(el.dataset.id).label = el.value.trim() || 'Untitled field'; builderField = el.dataset.id; saveRender(); };
App.inputs.fType = (el) => {
  const f = fieldOf(el.dataset.id); f.type = el.value;
  if (['select', 'checklist'].includes(f.type) && !f.options?.length) f.options = ['Option 1', 'Option 2'];
  builderField = f.id; saveRender();
};
App.inputs.fOptions = (el) => { fieldOf(el.dataset.id).options = el.value.split('\n').map(s => s.trim()).filter(Boolean); builderField = el.dataset.id; saveRender(); };
App.actions.fRequired = (el) => { const f = fieldOf(el.dataset.id); f.required = !f.required; builderField = f.id; saveRender(); };
App.actions.publishForm = () => { App.db.formVersion += 1; audit(`Published form version ${App.db.formVersion}`, bAct().permit); saveRender(); toast(`Form version ${App.db.formVersion} published`); };

/* ---------- rules & documents ---------- */
App.route('rules', {
  title: 'Conditional Rules',
  render: () => `${pageHead('Conditional Rules', 'What happens when a requester selects an activity.')}
    <div class="card"><div class="card-body rules">
      <div class="rule"><span class="kw">ALWAYS</span><span class="chip">Any application</span>${icon('arrowRight', 15)}<span class="chip solid">${icon('file', 12)}General PTW</span><span class="chip">${App.db.generalDocs.length} documents</span></div>
      ${App.db.activities.map(a => `<div class="rule ${a.enabled ? '' : 'off'}"><span class="kw">IF</span>${actTag(a.id)}${icon('arrowRight', 15)}<span class="chip solid">${icon('link', 12)}${esc(a.permit)}</span><span class="chip">${a.fields.length} fields</span>${a.docs.map(d => `<span class="chip">${icon('paperclip', 12)}${esc(d)}</span>`).join('')}${a.enabled ? '' : '<span class="pill closed">Disabled</span>'}</div>`).join('')}
    </div></div>`
});

App.route('documents', {
  title: 'Document Requirements',
  render: () => {
    const group = (title, ico, color, list, key) => `<section class="card"><div class="card-head"><h2><span style="color:${color}">${icon(ico, 16)}</span>${esc(title)}</h2><button class="btn sm" data-action="addDocReq" data-key="${key}">${icon('plus', 13)}Add</button></div>
      <div class="card-body"><div class="doc-list">${list.map((d, i) => `<div class="doc"><span class="doc-ico">${icon('paperclip', 16)}</span><div><strong>${esc(d)}</strong><span>Mandatory</span></div><button class="icon-btn" data-action="delDocReq" data-key="${key}" data-i="${i}" aria-label="Remove">${icon('trash', 15)}</button></div>`).join('') || '<p class="muted">No documents required.</p>'}</div></div></section>`;
    return `${pageHead('Document Requirements', 'Attachments required per permit type.')}
      ${group('General Permit to Work', 'file', '#2563EB', App.db.generalDocs, 'general')}
      ${App.db.activities.map(a => group(a.permit, a.icon, esc(a.color), a.docs, a.id)).join('')}`;
  }
});
const docList = (key) => key === 'general' ? App.db.generalDocs : actById(key).docs;
App.actions.addDocReq = (el) => modal('Add document requirement', `<form data-submit="saveDocReq" data-key="${el.dataset.key}" id="dr-form"><label class="field"><span>Document name</span><input name="name" required></label></form>`,
  `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="dr-form">Add</button>`);
App.actions.saveDocReq = (form) => {
  const list = docList(form.dataset.key), name = form.elements.name.value.trim();
  if (!name || list.includes(name)) { toast('Enter a name that is not already listed', 'error'); return; }
  list.push(name); audit('Added document requirement', name); closeOverlay(); saveRender();
};
App.actions.delDocReq = (el) => { const [gone] = docList(el.dataset.key).splice(+el.dataset.i, 1); audit('Removed document requirement', gone); saveRender(); };

/* ---------- workflow builder ---------- */
App.route('workflow', {
  title: 'Workflow Builder',
  render: () => {
    const wf = App.db.workflow;
    return `${pageHead('Approval Workflow Builder', `Sequential workflow · version ${App.db.workflowVersion}. Submitted permits keep the route they were filed with.`, `<button class="btn" data-action="addStage">${icon('plus', 15)}Add stage</button><button class="btn primary" data-action="publishFlow">${icon('check', 15)}Publish</button>`)}
      <div class="wf">
        <div>${wf.map((s, i) => `<div class="stage-card">
            <span class="stage-num">${i + 1}</span>
            <div class="stage-info"><strong>${esc(s.name)} ${s.mandatory ? `<span class="chip">${icon('lock', 11)}Safety gate</span>` : ''}</strong><span>${esc(s.desc)}</span></div>
            <select class="compact" data-change="stageUser" data-i="${i}" aria-label="Approver">${App.db.users.filter(u => u.status === 'Active').map(u => `<option value="${u.id}" ${s.userId === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
            <button class="icon-btn sm" data-action="moveStage" data-i="${i}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon('chevronUp', 14)}</button>
            <button class="icon-btn sm" data-action="moveStage" data-i="${i}" data-dir="1" aria-label="Move down" ${i === wf.length - 1 ? 'disabled' : ''}>${icon('chevronDown', 14)}</button>
            <button class="icon-btn sm" data-action="removeStage" data-i="${i}" aria-label="Remove stage" ${s.mandatory ? 'disabled title="Mandatory safety gate"' : ''}>${icon(s.mandatory ? 'lock' : 'trash', 14)}</button>
          </div>`).join('<div class="connector"></div>')}</div>
        <section class="card"><div class="card-head"><h2>${icon('eye', 15)}Preview</h2></div><div class="card-body"><div class="mini-flow">
          <span class="node start">Submitted</span>${wf.map(s => `<span class="node">${esc(s.name)}</span>`).join('')}<span class="node end">Approved</span><span class="node">Safety checks</span><span class="node end">Active</span>
        </div></div></section>
      </div>`;
  }
});
App.inputs.stageUser = (el) => { App.db.workflow[+el.dataset.i].userId = el.value; App.save(); toast('Approver assigned'); };
App.actions.moveStage = (el) => {
  const w = App.db.workflow, i = +el.dataset.i, j = i + +el.dataset.dir;
  [w[i], w[j]] = [w[j], w[i]]; saveRender();
};
App.actions.removeStage = (el) => { App.db.workflow.splice(+el.dataset.i, 1); saveRender(); };
App.actions.addStage = () => modal('Add approval stage', `<form data-submit="saveStage" id="st-form">
  <label class="field"><span>Stage name</span><input name="name" placeholder="e.g. Quality Department" required></label>
  <label class="field"><span>What is checked</span><textarea name="desc" rows="2" required></textarea></label></form>`,
  `<button class="btn ghost" data-action="closeOverlay">Cancel</button><button class="btn primary" type="submit" form="st-form">Add stage</button>`);
App.actions.saveStage = (form) => {
  const f = form.elements;
  App.db.workflow.push({ id: 's' + Date.now(), name: f.name.value.trim(), desc: f.desc.value.trim(), userId: App.me().id, mandatory: false });
  closeOverlay(); saveRender();
};
App.actions.publishFlow = () => { App.db.workflowVersion += 1; audit(`Published approval workflow v${App.db.workflowVersion}`, 'Default workflow'); saveRender(); toast(`Workflow v${App.db.workflowVersion} published`); };

/* ---------- reports, audit, settings ---------- */
App.route('reports', {
  title: 'Reports',
  render: () => {
    const total = App.db.permits.length;
    return `${pageHead('Reports', 'Summary of permit records.', `<button class="btn" data-action="exportCSV">${icon('download', 15)}Export CSV</button>`)}
      <div class="stats">
        ${statCard('Total permits', total, 'file', '#2563EB', 'All records')}
        ${statCard('Active', countBy('active'), 'activity', '#10B981', 'On site now')}
        ${statCard('In pipeline', countBy('submitted', 'review', 'hold'), 'clock', '#F59E0B', 'Not yet approved')}
        ${statCard('Rejected', countBy('rejected'), 'xCircle', '#EF4444', 'All time')}
      </div>
      <div class="grid-2-1"><div>${card('Monthly volume', areaChart())}</div>
      <div>${card('Status breakdown', `<div class="bars">${Object.keys(STATUS).filter(s => countBy(s)).map(s => `<div class="bar-row"><span class="bar-label">${statusGlyph(s)}${STATUS[s].label}</span><div class="bar"><i style="width:${(countBy(s) / total) * 100}%;background:${STATUS[s].color}"></i></div><b>${countBy(s)}</b></div>`).join('')}</div>`)}${card('By special activity', activityBars())}</div></div>`;
  }
});
App.actions.exportCSV = () => {
  const cell = (v) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheets from reading it as a formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const waiting = (p) => ['submitted', 'review', 'hold'].includes(p.status) ? p.flow[p.stage]?.name || '' : p.status === 'returned' ? 'Requester' : '';
  const approvers = (p) => p.history.filter(h => h.action === 'approved' && h.rev === p.revision).map(h => userById(h.by).name).join('; ');
  const rows = [['Permit', 'Title', 'Status', 'Waiting on', 'Approved by', 'Building', 'Start', 'End', 'Requester'], ...App.db.permits.map(p => [p.id, p.title, STATUS[p.status].label, waiting(p), approvers(p), p.building, p.start, p.end, userById(p.requester).name])];
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'eptw-permits.csv' });
  a.click(); URL.revokeObjectURL(url);
};

App.route('audit', {
  title: 'Audit Logs',
  render: () => `${pageHead('Audit Logs', 'Who did what, and when.')}
    <div class="table-wrap"><table><thead><tr><th>When</th><th>User</th><th>Action</th><th>Target</th></tr></thead><tbody>
    ${App.db.audit.map(a => `<tr><td class="muted">${fmtDateTime(a.at)}</td><td><span class="person">${avatar(a.userId)}${esc(userById(a.userId).name)}</span></td><td>${esc(a.action)}</td><td class="mono">${esc(a.target)}</td></tr>`).join('')}
    </tbody></table></div>`
});

App.route('settings', {
  title: 'Settings',
  render: () => `${pageHead('Settings', 'Preferences.')}
    <div class="narrow">
      ${card('New accounts', `<div class="between"><div><strong>Require Admin approval</strong><p class="muted">Off: people who register can request permits right away. On: they wait until you approve them.</p></div>${switchBtn(App.db.requireApproval, 'toggleApproval', '', 'Require Admin approval')}</div>`)}
      ${card('Appearance', `<div class="between"><div><strong>Dark mode</strong><p class="muted">Switch between light and dark theme.</p></div>${switchBtn(document.documentElement.dataset.theme === 'dark', 'theme', '', 'Dark mode')}</div>`)}
    </div>`
});
App.actions.toggleApproval = () => {
  App.db.requireApproval = !App.db.requireApproval;
  audit(`${App.db.requireApproval ? 'Turned on' : 'Turned off'} account approval`, 'Settings');
  App.save(); App.render();
};
