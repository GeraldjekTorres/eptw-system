/* Login, Registration, Forgot password (simulated) */
function authLayout(inner) {
  return `<div class="auth">
    <section class="auth-art">
      <div class="brand">${brandMark(48)}<div class="brand-text"><strong>e-PTW</strong><span>Electronic Permit to Work</span></div></div>
      <div class="auth-copy">
        <h2>Every job starts<br>with a safe permit.</h2>
        <p>Prepare, review, approve and monitor work permits in one place, from the General PTW down to every specialized permit.</p>
        <div class="preview-card">
          <div class="preview-head"><span>PTW-2026-0018</span><span class="live"><i></i>Under Review</span></div>
          <strong>Pipe support welding at cooling tower</strong>
          <div class="preview-tags"><span>${icon('flame', 12)}Hot Work</span><span>${icon('height', 12)}Working at Heights</span></div>
          <div class="preview-steps">${['Project', 'Area', 'Engineering', 'OSH', 'Security'].map((n, i) => `<div class="${i < 3 ? 'done' : i === 3 ? 'now' : ''}"><span>${i < 3 ? icon('check', 11) : ''}</span><small>${n}</small></div>`).join('')}</div>
        </div>
      </div>
      <p class="auth-foot">Electronic Permit to Work</p>
    </section>
    <section class="auth-form"><div class="auth-box"><img class="brand-mark auth-logo" src="assets/logo.png" alt="e-PTW: Electronic Permit to Work">${inner}</div></section>
  </div>`;
}
const field = (label, name, type, ico, placeholder, value = '') => `
  <label class="field"><span>${label}</span>
    <div class="input-ico">${icon(ico, 16)}<input name="${name}" type="${type}" placeholder="${placeholder}" value="${value}" required></div>
  </label>`;

App.route('login', {
  title: 'Sign in', bare: true,
  render: () => authLayout(`
    <h1>Welcome back</h1><p class="muted">Sign in to the ${PERSONAS[App.role].label} portal.</p>
    <form data-submit="doLogin">
      ${field('Name or email', 'email', 'text', 'user', 'Juan Dela Cruz')}
      ${field('Password', 'password', 'password', 'lock', '••••••••')}
      <button class="btn primary block lg" type="submit">Sign in ${icon('arrowRight', 16)}</button>
    </form>
    ${App.role === 'requester'
      ? `<p class="center muted">No account yet? <a href="${App.url('register')}">Register</a></p><p class="center muted small">Forgot your password? Ask your Admin.</p>`
      : '<p class="center muted">No account or forgot your password? Ask your Admin.</p>'}`)
});
const askAdmin = () => authLayout(`<h1>Ask your Admin</h1><p class="muted">The Admin creates accounts and resets passwords.</p>
  <p class="center muted"><a href="${App.url('login')}">Back to sign in</a></p>`);
App.route('forgot', { title: 'Account help', bare: true, render: askAdmin });

/* Only requesters can sign themselves up. Account approval by the Admin is optional (Admin > Settings). */
App.route('register', {
  title: 'Register', bare: true,
  render: () => App.role !== 'requester' ? askAdmin() : authLayout(`
    <h1>Create your account</h1><p class="muted">Register so you can request work permits.</p>
    <form data-submit="doRegister">
      ${field('Full name', 'name', 'text', 'user', 'Juan Dela Cruz')}
      ${field('Department', 'department', 'text', 'building', 'Maintenance')}
      <label class="field"><span>Email (optional)</span><div class="input-ico">${icon('mail', 16)}<input name="email" type="email" placeholder="you@company.com"></div></label>
      ${field('Password (8 characters or more)', 'password', 'password', 'lock', '••••••••')}
      <button class="btn primary block lg" type="submit">Create account</button>
    </form>
    <p class="center muted">Already registered? <a href="${App.url('login')}">Sign in</a></p>`)
});
App.actions.doRegister = async (form) => {
  const f = form.elements, name = f.name.value.trim(), email = f.email.value.trim();
  if (f.password.value.length < 8) return toast('Password needs at least 8 characters', 'error');
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  const login = Backend.toEmail(email || name), password = f.password.value;
  let result;
  try {
    result = await Backend.register({ name, department: f.department.value.trim(), email: login, password });
    if (!result?.pending) await Backend.signIn(login, password);
  } catch (e) {
    button.disabled = false;
    return toast(e.message, 'error');
  }
  if (result?.pending) {
    App.go('login');
    return toast(`Registration sent. After the Admin approves it, sign in with ${email || name}.`);
  }
  App.go('dashboard');
  toast(`Welcome! Next time, sign in with ${email || name}.`);
};

App.actions.doLogin = async (form) => {
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    await Backend.signIn(form.elements.email.value, form.elements.password.value);
  } catch (e) {
    button.disabled = false;
    toast(e.message, 'error');
    return;
  }
  App.go('dashboard');
};
