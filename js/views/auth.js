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
      <p class="auth-foot">UI prototype · Mock data only</p>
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
    <h1>Welcome back</h1><p class="muted">Sign in with your company account.</p>
    <form data-submit="doLogin">
      ${App.role === 'admin'
        ? field('Name or email', 'email', 'text', 'user', 'Juan Dela Cruz') + field('Password', 'password', 'password', 'lock', '••••••••')
        : field('Work email', 'email', 'email', 'mail', 'you@company.com', 'gerald.torres@company.com') + field('Password', 'password', 'password', 'lock', '••••••••', 'demo1234')}
      <div class="between"><label class="check"><input type="checkbox" checked> Keep me signed in</label><a href="${App.url('forgot')}">Forgot password?</a></div>
      <button class="btn primary block lg" type="submit">Sign in ${icon('arrowRight', 16)}</button>
    </form>
    <p class="center muted">No account yet? <a href="${App.url('register')}">Register</a></p>`)
});

App.route('register', {
  title: 'Register', bare: true,
  render: () => authLayout(`
    <h1>Create your account</h1><p class="muted">For internal employees. An Admin reviews new registrations.</p>
    <form data-submit="doRegister">
      ${field('Full name', 'name', 'text', 'user', 'Juan Dela Cruz')}
      ${field('Work email', 'email', 'email', 'mail', 'you@company.com')}
      ${field('Department', 'dept', 'text', 'building', 'Maintenance')}
      ${field('Password', 'password', 'password', 'lock', 'At least 8 characters')}
      <button class="btn primary block lg" type="submit">Request account</button>
    </form>
    <p class="center muted">Already registered? <a href="${App.url('login')}">Sign in</a></p>`)
});

App.route('forgot', {
  title: 'Forgot password', bare: true,
  render: () => authLayout(`
    <h1>Reset password</h1><p class="muted">We will send a reset link to your work email.</p>
    <form data-submit="doForgot">
      ${field('Work email', 'email', 'email', 'mail', 'you@company.com')}
      <button class="btn primary block lg" type="submit">Send reset link</button>
    </form>
    <p class="center muted"><a href="${App.url('login')}">Back to sign in</a></p>`)
});

App.actions.doLogin = async (form) => {
  if (App.role === 'admin') {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await Backend.signInAdmin(form.elements.email.value, form.elements.password.value);
    } catch (e) {
      button.disabled = false;
      toast(e.message, 'error');
      return;
    }
  } else App.signed[App.role] = true;
  App.save(); App.go('dashboard');
};
App.actions.doRegister = (form) => {
  const f = form.elements;
  App.db.users.push({ id: 'u' + Date.now(), name: f.name.value.trim(), email: f.email.value.trim(), dept: f.dept.value.trim(), role: 'Requester', color: '#2563EB', status: 'Pending' });
  App.save(); App.go('login');
  toast('Registration sent. Waiting for Admin approval (simulated).');
};
App.actions.doForgot = () => { App.go('login'); toast('Reset link sent (simulated). No email was actually sent.', 'info'); };
