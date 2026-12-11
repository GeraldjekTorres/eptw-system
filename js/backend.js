/* Supabase connection. Only the Admin portal signs in for real so far; the other portals are still simulated.
   The publishable key is meant to be public. Access is enforced by Row Level Security in the database. */
const Backend = {
  client: window.supabase?.createClient(
    'https://npooynwyuhfcaoluzbbf.supabase.co',
    'sb_publishable_t8NX-fmNkoKhsRnzP2ND6A_cFLjwtn4',
    { auth: { detectSessionInUrl: false } } // the address hash belongs to the app router
  ),

  /* "First Last" and "first.last" both mean first.last@eptw.local */
  toEmail(login) {
    const v = login.trim().toLowerCase();
    return v.includes('@') ? v : `${v.replace(/\s+/g, '.')}@eptw.local`;
  },

  async adminProfile(userId) {
    const { data, error } = await this.client.from('profiles').select('full_name, email, department, role, status').eq('id', userId).maybeSingle();
    if (error) throw error;
    return data && data.role === 'Admin' && data.status === 'Active' ? data : null;
  },

  /* Show the signed-in admin's name in place of the sample admin */
  useProfile(p) {
    Object.assign(userById(PERSONAS.admin.userId), { name: p.full_name, email: p.email, dept: p.department });
    App.signed.admin = true;
    App.save();
  },

  async signInAdmin(login, password) {
    if (!this.client) throw new Error('Cannot reach the server. Check your internet connection.');
    const { data, error } = await this.client.auth.signInWithPassword({ email: this.toEmail(login), password });
    if (error) throw new Error(error.code === 'invalid_credentials' ? 'Wrong name or password' : error.message);
    const profile = await this.adminProfile(data.user.id);
    if (!profile) {
      await this.client.auth.signOut();
      throw new Error('This account is not an admin');
    }
    this.useProfile(profile);
  },

  /* On page load, trust the server session and not the flag saved in this browser */
  async restore() {
    try {
      const session = this.client && (await this.client.auth.getSession()).data.session;
      const profile = session && await this.adminProfile(session.user.id);
      if (profile) return this.useProfile(profile);
    } catch (e) { console.error(e); }
    delete App.signed.admin;
    App.save();
  },

  async signOut() {
    await this.client?.auth.signOut();
  }
};
