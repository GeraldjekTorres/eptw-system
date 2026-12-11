/* Dashboards, requests, tracking, notifications, profile, approver queue/history */
const countBy = (...st) => App.db.permits.filter(p => st.includes(p.status)).length;
const mine = () => App.db.permits.filter(p => p.requester === App.me().id);
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function areaChart() {
  // last six months, counted from real permit records
  const now = new Date();
  const keys = [5, 4, 3, 2, 1, 0].map(n => new Date(now.getFullYear(), now.getMonth() - n, 1));
  const months = keys.map(d => d.toLocaleDateString('en-US', { month: 'short' }));
  const count = (test) => keys.map(d => {
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return App.db.permits.filter(p => p.history.some(h => test(p, h) && h.at.startsWith(month))).length;
  });
  const a = count((p, h) => h.action === 'submitted' && h.rev === 1);
  const b = count((p, h) => h.action === 'approved' && h.stage === p.flow[p.flow.length - 1]?.name);
  const W = 600, H = 190, max = Math.max(5, ...a, ...b);
  const pts = (d) => d.map((v, i) => [16 + i * ((W - 32) / (d.length - 1)), H - 26 - (v / max) * (H - 44)]);
  const line = (p) => p.map((q, i) => {
    if (!i) return `M${q[0]},${q[1]}`;
    const prev = p[i - 1], mx = (prev[0] + q[0]) / 2;
    return `C${mx},${prev[1]} ${mx},${q[1]} ${q[0]},${q[1]}`;
  }).join(' ');
  const pa = pts(a), pb = pts(b);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Permits submitted and approved per month">
    <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563EB" stop-opacity=".22"/><stop offset="1" stop-color="#2563EB" stop-opacity="0"/></linearGradient></defs>
    ${[0, 1, 2, 3].map(i => `<line x1="16" x2="${W - 16}" y1="${18 + i * 48.7}" y2="${18 + i * 48.7}" class="gridline"/>`).join('')}
    <path d="${line(pa)} L${pa[5][0]},${H - 26} L${pa[0][0]},${H - 26}Z" fill="url(#g1)"/>
    <path d="${line(pa)}" fill="none" stroke="#2563EB" stroke-width="2.2"/>
    <path d="${line(pb)}" fill="none" stroke="#10B981" stroke-width="2.2"/>
    ${pa.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#2563EB"><title>${months[i]}: ${a[i]} submitted</title></circle>`).join('')}
    ${pb.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#10B981"><title>${months[i]}: ${b[i]} approved</title></circle>`).join('')}
    ${months.map((m, i) => `<text x="${pa[i][0]}" y="${H - 6}" text-anchor="middle">${m}</text>`).join('')}
  </svg>
  <div class="legend"><span><i style="background:#2563EB"></i>Submitted</span><span><i style="background:#10B981"></i>Approved</span></div>`;
}

function activityBars() {
  const rows = App.db.activities.map(a => ({ a, n: App.db.permits.filter(p => p.activities.includes(a.id)).length }));
  const max = Math.max(1, ...rows.map(r => r.n));
  return `<div class="bars">${rows.map(({ a, n }) => `
    <div class="bar-row"><span class="bar-label"><span style="color:${esc(a.color)}">${icon(a.icon, 14)}</span>${esc(a.name)}</span>
      <div class="bar"><i style="width:${(n / max) * 100}%;background:${esc(a.color)}"></i></div><b>${n}</b></div>`).join('')}</div>`;
}

function feed(limit = 6) {
  return `<ul class="feed">${App.db.audit.slice(0, limit).map(a => `
    <li>${avatar(a.userId, 26)}<div><p><strong>${esc(userById(a.userId).name)}</strong> ${esc(a.action.charAt(0).toLowerCase() + a.action.slice(1))}</p><span>${esc(a.target)} · ${fmtDateTime(a.at)}</span></div></li>`).join('')}</ul>`;
}

const card = (title, body, extra = '', cls = '') => `<section class="card ${cls}"><div class="card-head"><h2>${title}</h2>${extra}</div><div class="card-body">${body}</div></section>`;

function requesterDash() {
  const list = mine();
  const n = (...s) => list.filter(p => s.includes(p.status)).length;
  const needs = list.filter(p => ['returned', 'draft'].includes(p.status));
  const live = list.find(p => p.status === 'review');
  return `${pageHead(`${greeting()}, ${esc(App.me().name.split(' ')[0])}`, 'Here is what is happening with your permits.', `<button class="btn primary" data-action="newPermit">${icon('plus', 15)}New permit</button>`)}
    <div class="stats">
      ${statCard('Under review', n('submitted', 'review'), 'clock', '#F59E0B', 'Waiting for approvers', 'tracking')}
      ${statCard('Active', n('active'), 'activity', '#10B981', 'Work in progress', 'requests')}
      ${statCard('Approved', n('approved'), 'shieldCheck', '#2563EB', 'Pending safety checks', 'requests')}
      ${statCard('Needs action', needs.length, 'alert', '#F97316', 'Returned or draft', 'requests')}
    </div>
    ${live ? card('In progress', `<div class="between"><div><span class="mono muted">${live.id}</span><h3 class="mt0">${esc(live.title)}</h3></div><button class="btn" data-go="permit/${live.id}">Open ${icon('arrowRight', 14)}</button></div>${approvalStepper(live)}`) : ''}
    <div class="grid-2-1">
      <div><div class="section-title">Needs your attention</div>${groupedList(needs)}
        <div class="section-title">Recent permits</div>${groupedList(list.filter(p => !needs.includes(p)).slice(0, 6))}</div>
      <div>${card('Recent activity', feed())}</div>
    </div>`;
}

function approverDash() {
  const queue = App.db.permits.filter(p => ['submitted', 'review'].includes(p.status));
  return `${pageHead(`${greeting()}, ${esc(App.me().name.split(' ')[0])}`, `${queue.length} applications are waiting in the approval pipeline.`, `<button class="btn primary" data-go="queue">${icon('shieldCheck', 15)}Review queue</button>`)}
    <div class="stats">
      ${statCard('Pending', queue.length, 'inbox', '#F59E0B', 'In the pipeline', 'queue')}
      ${statCard('On hold', countBy('hold'), 'pause', '#A855F7', 'Awaiting information', 'lifecycle')}
      ${statCard('Active on site', countBy('active'), 'activity', '#10B981', 'Authorized work', 'lifecycle')}
      ${statCard('Returned', countBy('returned'), 'undo', '#F97316', 'With requester', 'history')}
    </div>
    <div class="grid-2-1">
      <div>${card('Permit volume', areaChart())}
        <div class="section-title">Waiting for review</div>${groupedList(queue)}</div>
      <div>${card('By special activity', activityBars())}${card('Recent activity', feed())}</div>
    </div>`;
}

App.route('dashboard', {
  title: 'Dashboard',
  render: () => ({ requester: requesterDash, approver: approverDash, security: securityDash, admin: adminDash }[App.role]())
});

/* ---------- My requests with filter tabs ---------- */
const reqFilter = { tab: 'all', q: '' };
const TABS = {
  all: ['All', null],
  open: ['In progress', ['submitted', 'review', 'hold', 'returned']],
  live: ['Approved & active', ['approved', 'active', 'suspended']],
  draft: ['Drafts', ['draft']],
  done: ['Finished', ['completed', 'closed', 'rejected', 'expired', 'cancelled']]
};
function filteredMine() {
  const st = TABS[reqFilter.tab][1];
  const q = reqFilter.q.toLowerCase();
  return mine().filter(p => (!st || st.includes(p.status)) && (!q || `${p.id} ${p.title} ${p.building}`.toLowerCase().includes(q)));
}
App.route('requests', {
  title: 'My Requests',
  render: () => `${pageHead('My Requests', 'All permit applications you created.', `<button class="btn primary" data-action="newPermit">${icon('plus', 15)}New permit</button>`)}
    <div class="toolbar">
      <div class="tabs">${Object.entries(TABS).map(([k, [label]]) => `<button class="tab ${reqFilter.tab === k ? 'active' : ''}" data-action="reqTab" data-tab="${k}">${label}</button>`).join('')}</div>
      <div class="input-ico sm">${icon('search', 14)}<input data-input="reqSearch" placeholder="Filter permits…" value="${esc(reqFilter.q)}"></div>
    </div>
    <div id="req-list">${groupedList(filteredMine())}</div>`
});
App.actions.reqTab = (el) => { reqFilter.tab = el.dataset.tab; App.render(); };
App.inputs.reqSearch = (el) => { reqFilter.q = el.value; document.getElementById('req-list').innerHTML = groupedList(filteredMine()); };

App.route('tracking', {
  title: 'Tracking',
  render: () => {
    const list = mine().filter(p => !['draft', 'closed', 'completed', 'cancelled'].includes(p.status));
    return `${pageHead('Tracking', 'Follow each application through the approval workflow.')}
      ${list.map(p => `<section class="card track"><div class="card-body">
        <div class="between"><div><span class="mono muted">${p.id}</span> ${badge(p.status)}<h3>${esc(p.title)}</h3></div>
        <button class="btn" data-go="permit/${p.id}">Details ${icon('arrowRight', 14)}</button></div>
        ${approvalStepper(p)}</div></section>`).join('') || `<div class="card">${empty('route', 'Nothing to track', 'Submitted permits will show up here.')}</div>`}`;
  }
});

App.route('notifications', {
  title: 'Inbox',
  render: () => `${pageHead('Inbox', 'Updates about permits.', `<button class="btn" data-action="readAll">${icon('check', 15)}Mark all as read</button>`)}
    <div class="list">${App.db.notifications.map(n => `
      <div class="row notif ${n.read ? '' : 'unread'}" data-action="openNotif" data-id="${n.id}">
        <span class="notif-ico">${icon(n.icon, 16)}</span>
        <div class="notif-text"><strong>${esc(n.title)}</strong><span>${esc(n.body)}</span></div>
        <span class="muted small">${fmtDateTime(n.at)}</span>
        <i class="unread-dot"></i>
      </div>`).join('') || empty('inbox', 'Inbox zero', 'You are all caught up.')}</div>`
});
App.actions.readAll = () => { App.db.notifications.forEach(n => n.read = true); App.save(); App.render(); };
App.actions.openNotif = (el) => {
  const n = App.db.notifications.find(x => x.id === el.dataset.id);
  n.read = true; App.save(); App.go('permit/' + n.permit);
};

App.route('profile', {
  title: 'Profile',
  render: () => {
    const u = App.me();
    return `${pageHead('Profile', 'Your account details.')}
      <div class="narrow">
        <section class="card"><div class="cover"></div><div class="card-body profile">
          ${avatar(u.id, 64)}<div><h2>${esc(u.name)}</h2><p class="muted">${esc(u.role)} · ${esc(u.dept)}</p></div></div></section>
        <section class="card"><div class="card-head"><h2>Account</h2></div><div class="card-body">
          <form data-submit="saveProfile" class="form-grid">
            <label class="field"><span>Full name</span><input name="name" value="${esc(u.name)}" required></label>
            <label class="field"><span>Email</span><input value="${esc(u.email)}" disabled></label>
            <label class="field"><span>Department</span><input name="dept" value="${esc(u.dept)}" required></label>
            <label class="field"><span>Role</span><input value="${esc(u.role)}" disabled></label>
            <div class="span-2"><button class="btn primary" type="submit">Save changes</button> <button class="btn ghost" type="button" data-action="signOut">${icon('logout', 15)}Sign out</button></div>
          </form></div></section>
        <section class="card"><div class="card-head"><h2>Change password</h2></div><div class="card-body">
          <form data-submit="savePassword" class="form-grid">
            <label class="field"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
            <label class="field"><span>Type it again</span><input name="again" type="password" autocomplete="new-password" minlength="8" required></label>
            <div class="span-2"><button class="btn primary" type="submit">Change password</button></div>
          </form></div></section>
      </div>`;
  }
});
App.actions.saveProfile = (form) => {
  const { name, dept } = form.elements;
  act(() => Backend.updateMe(name.value.trim(), dept.value.trim()), 'Profile updated', form.querySelector('[type="submit"]'));
};
App.actions.savePassword = async (form) => {
  const { password, again } = form.elements;
  if (password.value.length < 8) return toast('Use at least 8 characters', 'error');
  if (password.value !== again.value) return toast('The two passwords do not match', 'error');
  try { await Backend.changePassword(password.value); } catch (e) { return toast(e.message, 'error'); }
  form.reset(); toast('Password changed');
};

/* ---------- Approver ---------- */
App.route('queue', {
  title: 'Pending Approvals',
  render: () => {
    const q = App.db.permits.filter(p => ['submitted', 'review'].includes(p.status));
    return `${pageHead('Pending Approvals', 'Open an application to review it and record your decision.')}
      <div class="list">${q.map(p => `
        <div class="row" data-go="permit/${p.id}" tabindex="0" role="link">
          <span class="row-id">${p.id}</span>${statusGlyph(p.status)}
          <span class="row-title">${esc(p.title)}</span>
          <span class="row-tags">${p.activities.map(actTag).join('')}</span>
          <span class="chip stage">${icon('shieldCheck', 12)}${esc(p.flow[p.stage].name)}</span>
          <span class="chip">${icon('calendar', 12)}${fmtDate(p.start)}</span>
          ${avatar(p.requester)}
        </div>`).join('') || empty('checkCircle', 'Queue is clear', 'No applications are waiting.')}</div>`;
  }
});

App.route('history', {
  title: 'Approval History',
  render: () => {
    const rows = App.db.permits.flatMap(p => p.history.filter(h => h.action !== 'submitted').map(h => ({ ...h, p }))).sort((a, b) => b.at.localeCompare(a.at));
    return `${pageHead('Approval History', 'Every recorded decision, with reviewer, time and revision.')}
      <div class="table-wrap"><table><thead><tr><th>Permit</th><th>Decision</th><th>Stage</th><th>Reviewer</th><th>Rev</th><th>Date</th></tr></thead>
      <tbody>${rows.map(r => `<tr class="click" data-go="permit/${r.p.id}">
        <td><span class="mono">${r.p.id}</span><div class="muted small">${esc(r.p.title)}</div></td>
        <td><span class="pill ${esc(r.action)}">${esc(r.action)}</span></td>
        <td>${esc(r.stage || '—')}</td>
        <td><span class="person">${avatar(r.by)}${esc(userById(r.by).name)}</span></td>
        <td>${r.rev}</td><td class="muted">${fmtDateTime(r.at)}</td></tr>`).join('')}</tbody></table></div>`;
  }
});

App.route('lifecycle', {
  title: 'Permit Management',
  render: () => `${pageHead('Permit Management', 'Activate, suspend, extend, complete and close permits. Open a permit to see its actions.')}
    ${groupedList(App.db.permits.filter(p => ['approved', 'active', 'suspended', 'hold', 'completed', 'expired'].includes(p.status)), ['approved', 'active', 'suspended', 'hold', 'completed', 'expired'])}`
});
