/* Security: dashboard, approved permits, QR verification, entry/exit */
let verifyId = '';

const onSite = () => App.db.entries.filter(e => !e.out);

function gateTable(entries) {
  if (!entries.length) return `<div class="card">${empty('users', 'No records', 'Personnel entries will appear here.')}</div>`;
  return `<div class="table-wrap"><table><thead><tr><th>Person</th><th>Permit</th><th>Time in</th><th>Time out</th><th></th></tr></thead><tbody>
    ${entries.map(e => `<tr><td><span class="person">${avatar(e.userId)}${esc(userById(e.userId).name)}</span></td>
      <td><a class="mono" href="${App.url('permit/' + e.permit)}">${e.permit}</a></td><td>${fmtDateTime(e.in)}</td>
      <td>${e.out ? fmtDateTime(e.out) : '<span class="pill approved">On site</span>'}</td>
      <td class="right">${e.out ? '' : `<button class="btn sm" data-action="checkOut" data-id="${e.id}">${icon('logout', 13)}Check out</button>`}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function securityDash() {
  return `${pageHead('Gate Overview', 'Verify permits before allowing entry.', `<button class="btn primary" data-go="verify">${icon('scan', 15)}Verify a permit</button>`)}
    <div class="stats">
      ${statCard('People on site', onSite().length, 'users', '#2563EB', 'Currently checked in', 'gatelog')}
      ${statCard('Active permits', countBy('active'), 'activity', '#10B981', 'Work authorized', 'approved')}
      ${statCard('Cleared, not started', countBy('approved'), 'clock', '#F59E0B', 'Awaiting safety checks', 'approved')}
      ${statCard('Suspended', countBy('suspended'), 'pause', '#E11D48', 'No entry for work', 'approved')}
    </div>
    <div class="section-title">Currently on site</div>${gateTable(onSite())}`;
}

App.route('approved', {
  title: 'Approved Permits',
  render: () => `${pageHead('Approved Permits', 'Permits with site access clearance.')}
    ${groupedList(App.db.permits.filter(p => ['active', 'approved', 'suspended'].includes(p.status)), ['active', 'approved', 'suspended'])}`
});

function verifyResult() {
  if (!verifyId) return `<div class="card">${empty('qr', 'Waiting for a scan', 'Pick a sample code or type a permit number.')}</div>`;
  const p = permitById(verifyId);
  if (!p) return `<div class="verdict bad">${icon('xCircle', 34)}<div><h2>Not found</h2><p>No permit matches “${esc(verifyId)}”.</p></div></div>`;
  const today = nowISO().slice(0, 10);
  const inWindow = today >= p.start && today <= p.end;
  const ok = p.status === 'active' && inWindow;
  const reason = ok ? 'Permit is active and within its validity dates.'
    : p.status !== 'active' ? `Permit status is ${STATUS[p.status].label}.` : `Today is outside the permit dates (${fmtDate(p.start)} to ${fmtDate(p.end)}).`;
  return `<div class="verdict ${ok ? 'ok' : 'bad'}">${icon(ok ? 'shieldCheck' : 'xCircle', 34)}<div><h2>${ok ? 'Entry allowed' : 'Do not allow entry'}</h2><p>${reason}</p></div></div>
    <section class="card"><div class="card-head"><h2><span class="mono">${p.id}</span></h2>${badge(p.status)}</div><div class="card-body">
      <h3 class="mt0">${esc(p.title)}</h3><p class="muted">${esc(p.building)} · ${esc(p.zone)} · ${esc(p.from)} – ${esc(p.to)}</p>
      <div class="doc-list">${p.personnel.map(uid => {
        const inside = onSite().find(e => e.userId === uid && e.permit === p.id);
        return `<div class="doc">${avatar(uid, 30)}<div><strong>${esc(userById(uid).name)}</strong><span>${esc(userById(uid).dept)}</span></div>
          ${inside ? `<button class="btn" data-action="checkOut" data-id="${inside.id}">${icon('logout', 14)}Check out</button>`
            : `<button class="btn success" data-action="checkIn" data-user="${uid}" data-permit="${p.id}" ${ok ? '' : 'disabled'}>${icon('login', 14)}Check in</button>`}</div>`;
      }).join('')}</div></div></section>`;
}

App.route('verify', {
  title: 'QR Verification',
  render: () => {
    const samples = ['PTW-2026-0013', 'PTW-2026-0012', 'PTW-2026-0011'].filter(permitById);
    return `${pageHead('QR Verification', 'Camera scanning is simulated. Click a sample code or enter the permit number.')}
      <div class="verify">
        <div>
          <section class="card"><div class="card-body">
            <div class="scanner"><span class="corner a"></span><span class="corner b"></span><span class="corner c"></span><span class="corner d"></span><div class="beam"></div>${icon('qr', 74)}</div>
            <form data-submit="doVerify" class="inline-form"><input name="code" placeholder="PTW-2026-0013" value="${esc(verifyId)}" required><button class="btn primary" type="submit">Verify</button></form>
            <div class="qr-samples">${samples.map(id => `<button data-action="scanSample" data-id="${id}">${mockQR(id, 74)}<span class="mono">${id.slice(-4)}</span></button>`).join('')}</div>
          </div></section>
        </div>
        <div>${verifyResult()}</div>
      </div>`;
  }
});
App.actions.doVerify = (form) => { verifyId = form.elements.code.value.trim().toUpperCase(); App.render(); };
App.actions.scanSample = (el) => { verifyId = el.dataset.id; App.render(); };
App.actions.checkIn = (el) => {
  App.db.entries.unshift({ id: 'e' + Date.now(), userId: el.dataset.user, permit: el.dataset.permit, in: nowISO(), out: null });
  audit('Recorded site entry', el.dataset.permit); App.save(); App.render(); toast(`${userById(el.dataset.user).name} checked in`);
};
App.actions.checkOut = (el) => {
  const e = App.db.entries.find(x => x.id === el.dataset.id);
  e.out = nowISO(); audit('Recorded site exit', e.permit); App.save(); App.render(); toast(`${userById(e.userId).name} checked out`);
};

App.route('gatelog', {
  title: 'Entry / Exit Log',
  render: () => `${pageHead('Entry / Exit Log', `${onSite().length} on site right now.`)}${gateTable(App.db.entries)}`
});
