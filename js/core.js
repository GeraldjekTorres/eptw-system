/* App core: state, router, shell, shared UI helpers. */
const App = {
  routes: {},
  actions: {},
  inputs: {},
  db: null,
  role: null,      // decided by the key in the link
  key: null,
  signed: {},      // which portals are signed in on this browser
  signedIn: false,
  ui: { collapsed: false },
  KEY: 'eptw.draft.v2',

  route(name, def) { this.routes[name] = def; },

  /* Records live in the database. Only the unfinished draft and screen preferences stay in the browser. */
  load() {
    this.db = Object.assign(seedData(), { users: [], permits: [], entries: [], audit: [], notifications: [] });
    try {
      this.db.draft = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      this.ui.collapsed = !!JSON.parse(localStorage.getItem('eptw.session') || '{}').collapsed;
    } catch (e) { /* storage unavailable */ }
  },
  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.db.draft));
      localStorage.setItem('eptw.session', JSON.stringify({ collapsed: this.ui.collapsed }));
    } catch (e) { /* storage unavailable: keep in memory */ }
    Backend.saveRead();
    Backend.saveConfig();
  },

  me() { return userById(PERSONAS[this.role].userId); },

  url(path) { return `#/${this.key}/${path}`; },

  go(path) {
    if (location.hash === this.url(path)) this.render();
    else location.hash = this.url(path);
  },

  current() {
    const [key = '', name = 'dashboard', ...params] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    return { key, name, params };
  },

  /* Match the key in the address to a portal, then draw the page */
  async open() {
    const { key } = this.current();
    const role = await roleForKey(key);
    if (role) await Backend.enter(role);
    if (this.current().key !== key) return; // address changed while checking
    this.role = role;
    this.key = role ? key : null;
    this.render();
  },

  /* A page is valid only if this portal owns it and the extra path parts make sense */
  isValid(name, params) {
    if (!AUTH_PAGES.includes(name) && !SHARED_PAGES.includes(name) && !PERSONAS[this.role].pages.includes(name)) return false;
    if (name === 'permit' || name === 'print') return params.length === 1 && (!this.signedIn || !!permitById(params[0]));
    return params.length === 0;
  },

  render() {
    const root = document.getElementById('app');
    let { name, params } = this.current();
    this.signedIn = !!(this.role && this.signed[this.role]);
    if (!this.role || !this.isValid(name, params)) {
      this.signedIn = false;
      this._last = null;
      closeOverlay();
      root.innerHTML = brokenPage();
      document.title = '404 · Page not found';
      return;
    }
    if (!this.signedIn && !AUTH_PAGES.includes(name)) { name = 'login'; params = []; }
    const def = this.routes[name];

    if (def.bare) {
      root.innerHTML = def.render(...params);
      document.title = `${def.title} · e-PTW`;
      return;
    }
    const scroller = document.querySelector('.content');
    const sameView = this._last === location.hash;
    const top = sameView && scroller ? scroller.scrollTop : 0;
    this._last = location.hash;
    const title = typeof def.title === 'function' ? def.title(...params) : def.title;
    root.innerHTML = shell(name, title, def.render(...params));
    labelTables();
    document.querySelector('.content').scrollTop = top;
    if (!sameView) document.querySelector('.page')?.classList.add('enter');
    document.title = `${title} · e-PTW`;
  },

  start() {
    this.load();
    window.addEventListener('focus', () => Backend.refresh());
    window.addEventListener('hashchange', () => { closeOverlay(); this.open(); });

    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el) {
        const fn = this.actions[el.dataset.action];
        if (fn) { e.preventDefault(); fn(el, e); }
        return;
      }
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); closeOverlay(); this.go(go.dataset.go); }
    });
    const onInput = (e) => {
      const el = e.target.closest('[data-input]');
      if (el && this.inputs[el.dataset.input]) this.inputs[el.dataset.input](el, e);
    };
    document.addEventListener('input', onInput);
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change]');
      if (el && this.inputs[el.dataset.change]) this.inputs[el.dataset.change](el, e);
    });
    document.addEventListener('submit', (e) => {
      e.preventDefault();
      const fn = this.actions[e.target.dataset.submit];
      if (fn) fn(e.target, e);
    });
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && this.signedIn) { e.preventDefault(); openPalette(); }
      else if (e.key === 'Escape') closeOverlay();
      else if (e.key === 'Enter' && document.querySelector('.palette')) document.querySelector('.palette-item:not([hidden])')?.click();
      else if (e.key === 'Enter' && !typing && e.target.matches('[data-go][tabindex]')) e.target.click();
      else if (e.key.toLowerCase() === 'c' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && this.signedIn && this.role === 'requester' && !document.querySelector('.overlay')) this.actions.newPermit();
    });
    this.open();
  }
};

async function roleForKey(key) {
  if (!key || !window.crypto?.subtle) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hash = [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  return Object.keys(PERSONAS).find(r => PERSONAS[r].keyHash === hash) || null;
}

/* Shown for any wrong link. Deliberately gives no hint and no way into a portal. */
function brokenPage() {
  return `<main class="nf">
    <div class="nf-tape top"></div>
    <svg class="nf-art" viewBox="0 0 240 150" role="img" aria-label="Safety barrier with warning lights">
      <ellipse cx="120" cy="138" rx="104" ry="7" fill="#000" opacity=".35"/>
      <path d="M52 50 40 134h12l12-84zM188 50l12 84h-12l-12-84z" fill="#64748B"/>
      <rect x="26" y="52" width="188" height="32" rx="6" fill="#FACC15"/>
      <path d="M44 52h22L46 84H26v-3zM88 52h22L90 84H68zM132 52h22l-20 32h-22zM176 52h22l-20 32h-22z" fill="#111827"/>
      <rect x="38" y="96" width="164" height="14" rx="4" fill="#F97316"/>
      <circle class="nf-light" cx="55" cy="40" r="10" fill="#FB923C"/>
      <circle class="nf-light two" cx="185" cy="40" r="10" fill="#FB923C"/>
      <path d="M96 46a24 24 0 0 1 48 0z" fill="#F8FAFC"/>
      <rect x="90" y="44" width="60" height="8" rx="4" fill="#E2E8F0"/>
      <rect x="115" y="20" width="10" height="14" rx="3" fill="#CBD5E1"/>
    </svg>
    <div class="nf-code">404</div>
    <h1>Restricted area</h1>
    <p>This page is broken or the link is not valid. Check that you have the complete link, or ask your Admin for it.</p>
    <span class="nf-chip"><i></i>No permit for this page</span>
    <div class="nf-tape bottom"></div>
  </main>`;
}

/* On phones tables turn into cards; each cell needs its column name */
function labelTables() {
  document.querySelectorAll('.table-wrap table').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.dataset.label = heads[i] || ''));
  });
}

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const userById = (id) => App.db.users.find(u => u.id === id) || { name: 'Unknown', color: '#94A3B8', dept: '', role: '' };
const permitById = (id) => App.db.permits.find(p => p.id === id);
const actById = (id) => App.db.activities.find(a => a.id === id);
const initials = (n) => n.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const nowISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fmtDate = (s) => s ? new Date(s.length === 10 ? s + 'T00:00' : s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
const fmtDateTime = (s) => s ? new Date(s).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

function avatar(userId, size = 22) {
  const u = userById(userId);
  return `<span class="avatar" style="--c:${esc(u.color)};width:${size}px;height:${size}px;font-size:${Math.round(size * .4)}px" title="${esc(u.name)}">${esc(initials(u.name))}</span>`;
}
function avatarStack(ids, size = 22) {
  return `<span class="avatar-stack">${ids.slice(0, 3).map(i => avatar(i, size)).join('')}${ids.length > 3 ? `<span class="avatar more" style="width:${size}px;height:${size}px">+${ids.length - 3}</span>` : ''}</span>`;
}
function badge(status) {
  const s = STATUS[status];
  return `<span class="badge" style="--c:${s.color}">${statusGlyph(status, 12)}${s.label}</span>`;
}
function actTag(id) {
  const a = actById(id);
  if (!a) return '';
  return `<span class="tag" style="--c:${esc(a.color)}">${icon(a.icon, 12)}${esc(a.name)}</span>`;
}
function empty(iconName, title, text, cta = '') {
  return `<div class="empty"><div class="empty-ico">${icon(iconName, 22)}</div><h3>${title}</h3><p>${text}</p>${cta}</div>`;
}
function pageHead(title, sub, actions = '') {
  return `<header class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="head-actions">${actions}</div></header>`;
}
function statCard(label, value, iconName, color, foot, go = '') {
  return `<${go ? `button data-go="${go}"` : 'div'} class="stat">
    <div class="stat-top"><span class="stat-ico" style="--c:${color}">${icon(iconName, 16)}</span><span>${label}</span></div>
    <div class="stat-val">${value}</div><div class="stat-foot">${foot}</div>
  </${go ? 'button' : 'div'}>`;
}

/* Linear-style permit rows grouped by status */
function permitRow(p) {
  return `<div class="row" data-go="permit/${p.id}" tabindex="0" role="link">
    <span class="row-id">${p.id}</span>
    ${statusGlyph(p.status)}
    <span class="row-title">${esc(p.title)}</span>
    <span class="row-tags">${p.activities.map(actTag).join('') || `<span class="tag" style="--c:#64748B" title="General only">${icon('file', 12)}General only</span>`}</span>
    <span class="chip hide-sm">${icon('pin', 12)}${esc(p.building)}</span>
    <span class="chip">${icon('calendar', 12)}${fmtDate(p.start)}</span>
    ${avatar(p.requester)}
  </div>`;
}
function groupedList(permits, order = ['returned', 'review', 'submitted', 'hold', 'suspended', 'active', 'approved', 'draft', 'completed', 'closed', 'rejected', 'expired', 'cancelled']) {
  if (!permits.length) return `<div class="card">${empty('inbox', 'No permits here', 'Nothing matches this view right now.')}</div>`;
  return `<div class="list">${order.map(st => {
    const g = permits.filter(p => p.status === st);
    return g.length ? `<div class="group-head">${statusGlyph(st)}<strong>${STATUS[st].label}</strong><span class="count">${g.length}</span></div>${g.map(permitRow).join('')}` : '';
  }).join('')}</div>`;
}

/* Stepper for approval flow */
function approvalStepper(p) {
  const done = ['approved', 'active', 'suspended', 'completed', 'closed', 'expired'].includes(p.status);
  return `<ol class="flow">${p.flow.map((s, i) => {
    let state = 'todo';
    if (done || i < p.stage) state = 'done';
    else if (i === p.stage && p.status !== 'draft') state = p.status === 'rejected' ? 'bad' : (p.status === 'returned' || p.status === 'hold') ? 'warn' : 'now';
    const ico = state === 'done' ? icon('check', 13) : state === 'bad' ? icon('x', 13) : state === 'warn' ? icon(p.status === 'hold' ? 'pause' : 'undo', 12) : `<b>${i + 1}</b>`;
    return `<li class="${state}"><span class="dot">${ico}</span><span class="flow-name">${esc(s.name)}</span><span class="flow-who">${esc(userById(s.userId).name)}</span></li>`;
  }).join('')}</ol>`;
}

function audit(action, target) {
  App.db.audit.unshift({ at: nowISO(), userId: App.me().id, action, target });
  Backend.log(action, target);
}

/* ---------- overlays ---------- */
function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'success' ? 'checkCircle' : type === 'error' ? 'xCircle' : 'info', 17)}<span>${esc(msg)}</span>`;
  document.getElementById('toast-root').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2800);
  setTimeout(() => el.remove(), 3200);
}
function modal(title, body, footer = '', wide = false) {
  document.getElementById('overlay-root').innerHTML = `
    <div class="overlay"><div class="backdrop" data-action="closeOverlay"></div>
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-action="closeOverlay" aria-label="Close">${icon('x')}</button></div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>
    </div>`;
  document.querySelector('.modal input, .modal textarea, .modal select')?.focus();
}
function closeOverlay() { document.getElementById('overlay-root').innerHTML = ''; }
App.actions.closeOverlay = closeOverlay;

/* ---------- navigation ---------- */
function navFor(role) {
  const pending = App.db.permits.filter(p => ['submitted', 'review'].includes(p.status)).length;
  const unread = App.db.notifications.filter(n => !n.read).length;
  if (role === 'requester') return [
    { items: [['dashboard', 'Dashboard', 'grid'], ['notifications', 'Inbox', 'inbox', unread]] },
    { label: 'Permits', items: [['requests', 'My Requests', 'file'], ['tracking', 'Tracking', 'route'], ['new', 'New Permit', 'filePlus']] },
    { label: 'Account', items: [['profile', 'Profile', 'user']] }
  ];
  if (role === 'approver') return [
    { items: [['dashboard', 'Dashboard', 'grid'], ['notifications', 'Inbox', 'inbox', unread]] },
    { label: 'Approvals', items: [['queue', 'Pending Approvals', 'shieldCheck', pending], ['history', 'Approval History', 'history'], ['lifecycle', 'Permit Management', 'activity']] },
    { label: 'Account', items: [['profile', 'Profile', 'user']] }
  ];
  if (role === 'security') return [
    { items: [['dashboard', 'Dashboard', 'grid']] },
    { label: 'Gate', items: [['approved', 'Approved Permits', 'shieldCheck'], ['verify', 'QR Verification', 'qr'], ['gatelog', 'Entry / Exit Log', 'login']] },
    { label: 'Account', items: [['profile', 'Profile', 'user']] }
  ];
  return [
    { items: [['dashboard', 'Dashboard', 'grid']] },
    { label: 'Organization', items: [['users', 'Users', 'users'], ['roles', 'Roles & Permissions', 'key'], ['locations', 'Locations', 'building']] },
    { label: 'Configuration', items: [['activities', 'Special Activities', 'hardhat'], ['forms', 'Form Builder', 'form'], ['rules', 'Conditional Rules', 'branch'], ['workflow', 'Workflow Builder', 'workflow'], ['documents', 'Documents', 'paperclip']] },
    { label: 'Insights', items: [['reports', 'Reports', 'chart'], ['audit', 'Audit Logs', 'list'], ['settings', 'Settings', 'settings']] }
  ];
}

function brandMark(size = 40) {
  return `<img class="brand-mark" src="assets/${size > 64 ? 'logo' : 'logo-sm'}.png" width="${size}" height="${size}" alt="e-PTW logo">`;
}

function shell(active, title, content) {
  const me = App.me();
  const unread = App.db.notifications.filter(n => !n.read).length;
  const dark = document.documentElement.dataset.theme === 'dark';
  const tabs = mobileTabs(App.role);
  const focused = active === 'permit' || active === 'new'; // full-screen pages with their own bottom bar
  const isRoot = !focused && tabs.some(t => t[0] === active);
  return `<div class="layout ${App.ui.collapsed ? 'collapsed' : ''} ${focused ? 'focused' : ''}">
    <aside class="sidebar">
      <div class="brand">${brandMark()}<div class="brand-text"><strong>e-PTW</strong><span>Permit to Work</span></div></div>
      <button class="side-search" data-action="palette" title="Search (Ctrl K)">${icon('search', 15)}<span>Search…</span><kbd>Ctrl K</kbd></button>
      ${App.role === 'requester' ? `<button class="side-new" data-action="newPermit" title="New permit (C)">${icon('plus', 16)}<span>New permit</span><kbd>C</kbd></button>` : ''}
      <nav>${navFor(App.role).map(sec => `
        ${sec.label ? `<div class="nav-label">${sec.label}</div>` : ''}
        ${sec.items.map(([path, label, ico, count]) => `<a href="${App.url(path)}" class="nav-item ${active === path ? 'active' : ''}" title="${label}">${icon(ico, 16)}<span>${label}</span>${count ? `<em>${count}</em>` : ''}</a>`).join('')}
      `).join('')}</nav>
      <button class="side-user" data-action="account" title="Account">
        ${avatar(me.id, 30)}
        <span class="side-user-text"><strong>${esc(me.name)}</strong><span>${PERSONAS[App.role].label} portal</span></span>
        ${icon('chevronUp', 14)}
      </button>
    </aside>
    <main class="main">
      <div class="topbar">
        <button class="icon-btn only-desktop" data-action="collapse" aria-label="Toggle sidebar">${icon('panel')}</button>
        ${isRoot ? `<span class="only-mobile">${brandMark(34)}</span>` : `<button class="icon-btn only-mobile" data-action="back" aria-label="Back">${icon('chevronLeft', 22)}</button>`}
        <div class="crumbs"><span>${PERSONAS[App.role].label}</span>${icon('chevronRight', 13)}<strong>${esc(title)}</strong></div>
        <div class="top-actions">
          <button class="role-pill" data-action="account" aria-label="Account">${icon(PERSONAS[App.role].icon, 14)}<span>${PERSONAS[App.role].label}</span></button>
          <button class="icon-btn" data-action="theme" aria-label="Toggle theme">${icon(dark ? 'sun' : 'moon')}</button>
          <button class="icon-btn" data-go="notifications" aria-label="Notifications">${icon('bell')}${unread ? '<i class="ping"></i>' : ''}</button>
        </div>
      </div>
      <div class="content"><div class="page">${content}</div></div>
      ${focused ? '' : `<nav class="tabbar" aria-label="Main">${tabs.map(([path, label, ico, count, fab]) => path === 'more'
        ? `<button class="tabbar-item ${isRoot ? '' : 'active'}" data-action="more">${icon(ico, 22)}<span>${label}</span></button>`
        : `<a href="${App.url(path)}" class="tabbar-item ${fab ? 'fab' : ''} ${active === path ? 'active' : ''}" ${path === 'new' ? 'data-action="newPermit"' : ''}><i>${icon(ico, fab ? 24 : 22)}${count ? `<em>${count}</em>` : ''}</i><span>${label}</span></a>`).join('')}</nav>`}
    </main>
  </div>`;
}

/* Bottom tab bar (phones): [route, label, icon, badge, isCenterButton] */
function mobileTabs(role) {
  const pending = App.db.permits.filter(p => ['submitted', 'review'].includes(p.status)).length;
  const unread = App.db.notifications.filter(n => !n.read).length;
  const more = ['more', 'More', 'menu'];
  return {
    requester: [['dashboard', 'Home', 'grid'], ['requests', 'Permits', 'file'], ['new', 'New', 'plus', 0, true], ['notifications', 'Inbox', 'inbox', unread], more],
    approver: [['dashboard', 'Home', 'grid'], ['queue', 'Approvals', 'shieldCheck', pending], ['history', 'History', 'history'], ['notifications', 'Inbox', 'inbox', unread], more],
    security: [['dashboard', 'Home', 'grid'], ['approved', 'Permits', 'shieldCheck'], ['verify', 'Scan', 'scan', 0, true], ['gatelog', 'Log', 'login'], more],
    admin: [['dashboard', 'Home', 'grid'], ['users', 'Users', 'users'], ['forms', 'Forms', 'form'], ['workflow', 'Workflow', 'workflow'], more]
  }[role];
}

App.actions.more = () => {
  const me = App.me();
  const dark = document.documentElement.dataset.theme === 'dark';
  modal('Menu', `<div class="sheet-user">${avatar(me.id, 44)}<div><strong>${esc(me.name)}</strong><span>${PERSONAS[App.role].label} portal</span></div></div>
    <div class="menu-grid">${navFor(App.role).flatMap(s => s.items).map(([path, label, ico]) => `<button data-go="${path}"><i>${icon(ico, 21)}</i><span>${label}</span></button>`).join('')}</div>
    <div class="menu-list">
      <button data-action="palette">${icon('search', 18)}<span>Search permits</span>${icon('chevronRight', 16)}</button>
      <button data-action="theme">${icon(dark ? 'sun' : 'moon', 18)}<span>${dark ? 'Light mode' : 'Dark mode'}</span>${icon('chevronRight', 16)}</button>
      <button data-action="signOut">${icon('logout', 18)}<span>Sign out</span>${icon('chevronRight', 16)}</button>
    </div>`);
};

function openPalette() {
  const pages = navFor(App.role).flatMap(s => s.items).map(([path, label, ico]) => ({ go: path, label, hint: 'Page', ico }));
  const permits = App.db.permits.map(p => ({ go: 'permit/' + p.id, label: p.title, hint: p.id, ico: 'file' }));
  document.getElementById('overlay-root').innerHTML = `
    <div class="overlay top"><div class="backdrop" data-action="closeOverlay"></div>
      <div class="palette" role="dialog" aria-label="Search">
        <div class="palette-input">${icon('search', 17)}<input data-input="palette" placeholder="Search permits or jump to a page…" autocomplete="off"><kbd>Esc</kbd></div>
        <div class="palette-list">${[...pages, ...permits].map(i => `<button class="palette-item" data-go="${i.go}" data-text="${esc((i.label + ' ' + i.hint).toLowerCase())}">${icon(i.ico, 15)}<span>${esc(i.label)}</span><small>${esc(i.hint)}</small></button>`).join('')}</div>
      </div>
    </div>`;
  document.querySelector('.palette input').focus();
}

App.inputs.palette = (el) => {
  const q = el.value.trim().toLowerCase();
  document.querySelectorAll('.palette-item').forEach(i => i.hidden = !i.dataset.text.includes(q));
};
App.actions.palette = openPalette;
App.actions.collapse = () => { App.ui.collapsed = !App.ui.collapsed; App.save(); document.querySelector('.layout').classList.toggle('collapsed'); };
App.actions.theme = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('eptw.theme', next); } catch (e) {}
  closeOverlay();
  App.render();
};
App.actions.account = () => {
  const me = App.me();
  modal('Account', `<div class="sheet-user">${avatar(me.id, 44)}<div><strong>${esc(me.name)}</strong><span>${PERSONAS[App.role].label} portal</span></div></div>`,
    `<button class="btn ghost" data-action="signOut">${icon('logout', 15)}Sign out</button>`);
};
App.actions.signOut = async () => {
  closeOverlay();
  await Backend.signOut();
  App.go('login');
};
