/* Supabase connection: sign-in, data loading, saving and live updates.
   The publishable key is meant to be public. Access is enforced in the database (Row Level Security and functions). */
const PORTAL_ROLES = {
  requester: ['Requester', 'Site Supervisor', 'Admin'],
  approver: ['Project Owner', 'Area Owner', 'Engineering', 'OSH', 'Security', 'Admin'],
  security: ['Security', 'Security Guard', 'Admin'],
  admin: ['Admin']
};
const USER_COLORS = ['#2563EB', '#DB2777', '#7C3AED', '#059669', '#D97706', '#0891B2', '#475569', '#E11D48', '#4F46E5', '#0D9488'];
const MAX_FILE = 10 * 1024 * 1024;
const CONFIG_KEYS = ['activities', 'generalDocs', 'workflow', 'locations', 'workflowVersion', 'formVersion', 'requireApproval'];

const toLocal = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
/* Throw on a Supabase error, otherwise hand back the data */
const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

const Backend = {
  client: null,
  portalName: null,
  userId: null,
  channel: null,
  savedConfig: null,   // JSON of the config as the server has it
  clients: {},

  /* Each portal keeps its own session, so one browser can have several portals open in tabs */
  connect(portal) {
    if (!window.supabase) throw new Error('Cannot reach the server. Check your internet connection.');
    this.portalName = portal;
    this.client = this.clients[portal] ||= window.supabase.createClient(
      'https://npooynwyuhfcaoluzbbf.supabase.co',
      'sb_publishable_t8NX-fmNkoKhsRnzP2ND6A_cFLjwtn4',
      { auth: { storageKey: `eptw.auth.${portal}`, detectSessionInUrl: false } } // the address hash belongs to the app router
    );
  },

  /* "First Last" and "first.last" both mean first.last@eptw.local */
  toEmail(login) {
    const v = login.trim().toLowerCase();
    return v.includes('@') ? v : `${v.replace(/\s+/g, '.')}@eptw.local`;
  },

  async profile(userId) {
    return check(await this.client.from('profiles').select('role, status').eq('id', userId).maybeSingle());
  },
  allowed(p) { return !!p && p.status === 'Active' && PORTAL_ROLES[this.portalName].includes(p.role); },

  /* Self sign-up from the Requester portal. The legacy anon key below is public, like the publishable key. */
  async register(body) {
    this.connect(App.role);
    const { data, error } = await this.client.functions.invoke('register', {
      body,
      headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5wb295bnd5dWhmY2FvbHV6YmJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5NjA3NTEsImV4cCI6MjExMjUzNjc1MX0.5TJyFDykA_G_rOpmhYpmUKiCChyOqxEetr7ZBNhQe80' }
    });
    if (!error) return data;
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.error || error.message);
  },

  /* Called whenever a portal link is opened: resume its saved session if it is still valid */
  async enter(portal) {
    if (this.portalName === portal && this.userId) return;
    this.leave();
    try {
      this.connect(portal);
      const session = check(await this.client.auth.getSession()).session;
      if (session && this.allowed(await this.profile(session.user.id))) await this.begin(session.user.id);
    } catch (e) {
      console.error(e);
      toast(e.message, 'error');
    }
  },

  async signIn(login, password) {
    this.connect(App.role);
    const { data, error } = await this.client.auth.signInWithPassword({ email: this.toEmail(login), password });
    if (error) throw new Error(error.code === 'invalid_credentials' ? 'Wrong name or password' : error.message);
    const profile = await this.profile(data.user.id);
    if (!this.allowed(profile)) {
      await this.client.auth.signOut({ scope: 'local' });
      throw new Error(profile?.status === 'Pending' ? 'Your account is still waiting for Admin approval' : 'This account cannot use this portal');
    }
    await this.begin(data.user.id);
  },

  async begin(userId) {
    this.userId = userId;
    PERSONAS[this.portalName].userId = userId;
    await this.load();
    App.signed = { [this.portalName]: true };
    this.listen();
  },

  /* Forget everything that came from the server */
  leave() {
    if (this.channel) this.client.removeChannel(this.channel);
    this.channel = null;
    this.userId = null;
    this.savedConfig = null;
    App.signed = {};
    if (App.db) Object.assign(App.db, { users: [], permits: [], entries: [], audit: [], notifications: [] });
  },

  async signOut() {
    const client = this.client;
    this.leave();
    await client?.auth.signOut({ scope: 'local' });
  },

  async load() {
    const [profiles, permits, entries, log, config] = (await Promise.all([
      this.client.from('profiles').select('*').order('created_at'),
      this.client.from('permits').select('*').order('created_at', { ascending: false }),
      this.client.from('gate_entries').select('*').order('time_in', { ascending: false }).limit(200),
      this.client.from('audit_log').select('*').order('at', { ascending: false }).limit(100),
      this.client.from('app_config').select('data').maybeSingle()
    ])).map(check);
    const db = App.db;

    db.users = profiles.map((u, i) => ({ id: u.id, name: u.full_name, email: u.email, dept: u.department, role: u.role, status: u.status, color: USER_COLORS[i % USER_COLORS.length] }));

    if (config) CONFIG_KEYS.forEach(k => { if (config.data[k] !== undefined) db[k] = config.data[k]; });
    db.workflow = db.workflow.map(s => ({ ...s, userId: db.users.some(u => u.id === s.userId) ? s.userId : db.users.find(u => u.role === s.role && u.status === 'Active')?.id || '' }));
    this.savedConfig = this.configJSON();

    db.permits = permits.map(r => ({
      activities: [], personnel: [], forms: {}, docs: {}, history: [], flow: [], ...r.data,
      id: r.id, requester: r.requester, status: r.status, stage: r.stage, revision: r.revision
    }));
    db.entries = entries.map(e => ({ id: String(e.id), userId: e.user_id, permit: e.permit_id, in: toLocal(e.time_in), out: e.time_out && toLocal(e.time_out) }));

    // The activity feed and the inbox are built from each permit's own history
    const events = db.permits.flatMap(p => p.history.map((h, i) => ({ ...h, permit: p, key: `${p.id}:${i}` })));
    const phrase = (h) => (HIST[h.action] || HIST.submitted)[1];
    db.audit = [
      ...events.map(h => ({ at: h.at, userId: h.by, action: phrase(h).replace(/^./, c => c.toUpperCase()), target: h.permit.id })),
      ...log.map(a => ({ at: toLocal(a.at), userId: a.user_id, action: a.action, target: a.target }))
    ].sort((a, b) => b.at.localeCompare(a.at));
    const read = this.readSet();
    db.notifications = events.filter(h => h.by !== this.userId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40)
      .map(h => ({ id: h.key, title: `${h.permit.id}: ${h.permit.title}`, body: `${userById(h.by).name} ${phrase(h)}${h.comment ? `. ${h.comment}` : ''}`, at: h.at, read: read.has(h.key), permit: h.permit.id, icon: (HIST[h.action] || HIST.submitted)[0] }));
  },

  readSet() {
    try { return new Set(JSON.parse(localStorage.getItem(`eptw.read.${this.userId}`) || '[]')); } catch (e) { return new Set(); }
  },
  saveRead() {
    if (!this.userId) return;
    const ids = this.readSet();
    App.db.notifications.filter(n => n.read).forEach(n => ids.add(n.id));
    try { localStorage.setItem(`eptw.read.${this.userId}`, JSON.stringify([...ids].slice(-300))); } catch (e) {}
  },

  /* Live updates: reload when a permit or gate record changes */
  listen() {
    let timer;
    const changed = () => { clearTimeout(timer); timer = setTimeout(() => this.refresh(), 300); };
    this.channel = this.client.channel(`live-${this.portalName}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'permits' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gate_entries' }, changed)
      .subscribe();
  },
  async refresh() {
    if (!this.userId) return;
    try { await this.load(); } catch (e) { console.error(e); return; }
    // do not redraw under someone who is typing
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (!typing && App.current().name !== 'new') App.render();
  },

  /* ---------- admin configuration ---------- */
  configJSON() { return JSON.stringify(Object.fromEntries(CONFIG_KEYS.map(k => [k, App.db[k]]))); },
  saveConfig() {
    if (this.portalName !== 'admin' || !this.userId || this.savedConfig === null) return;
    const json = this.configJSON();
    if (json === this.savedConfig) return;
    this.savedConfig = json;
    clearTimeout(this.configTimer);
    this.configTimer = setTimeout(async () => {
      const { error } = await this.client.from('app_config').upsert({ id: 1, data: JSON.parse(this.configJSON()), updated_at: new Date().toISOString() });
      if (error) { this.savedConfig = ''; toast('Settings were not saved: ' + error.message, 'error'); }
    }, 600);
  },
  async log(action, target) {
    const { error } = await this.client.from('audit_log').insert({ action, target: String(target) });
    if (error) console.error(error);
  },

  /* ---------- permits ---------- */
  async submit(data, editing) {
    return check(await this.client.rpc('submit_permit', { p_data: data, p_editing: editing || null }));
  },
  async decide(id, action, comment = '', end = null) {
    check(await this.client.rpc('decide_permit', { p_id: id, p_action: action, p_comment: comment, p_end: end }));
  },

  /* ---------- files ---------- */
  async upload(file) {
    if (file.size > MAX_FILE) throw new Error('File is too big. The limit is 10 MB.');
    const safe = file.name.replace(/[^a-z0-9._-]+/gi, '_').slice(-80);
    const path = `${this.userId}/${Date.now()}-${safe}`;
    const { error } = await this.client.storage.from('attachments').upload(path, file);
    if (error) throw new Error(/mime/i.test(error.message) ? 'Only PDF, Word or image files are allowed' : error.message);
    const kb = Math.max(1, Math.round(file.size / 1024));
    return { name: file.name, size: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`, path };
  },
  async attach(permitId, docName, file) {
    check(await this.client.rpc('attach_file', { p_id: permitId, p_doc: docName, p_file: await this.upload(file) }));
  },
  async fileUrl(path) {
    return check(await this.client.storage.from('attachments').createSignedUrl(path, 120)).signedUrl;
  },

  /* ---------- gate ---------- */
  async checkIn(permit, user) { check(await this.client.rpc('gate_check_in', { p_permit: permit, p_user: user })); },
  async checkOut(entry) { check(await this.client.rpc('gate_check_out', { p_entry: Number(entry) })); },

  /* ---------- accounts ---------- */
  async adminUsers(body) {
    const { error } = await this.client.functions.invoke('admin-users', { body });
    if (!error) return;
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.error || error.message);
  },
  async updateUser(id, patch) {
    check(await this.client.from('profiles').update(patch).eq('id', id).select().single());
  },
  async updateMe(name, department) { check(await this.client.rpc('update_my_profile', { p_name: name, p_department: department })); },
  async changePassword(password) { check(await this.client.auth.updateUser({ password })); }
};

/* Run a server action, reload, redraw, and report the result. Returns false if it failed. */
async function act(work, message, button) {
  if (button) button.disabled = true;
  try {
    await work();
  } catch (e) {
    if (button) button.disabled = false;
    toast(e.message, 'error');
    return false;
  }
  try { await Backend.load(); } catch (e) { console.error(e); }
  closeOverlay();
  App.render();
  if (message) toast(message);
  return true;
}
