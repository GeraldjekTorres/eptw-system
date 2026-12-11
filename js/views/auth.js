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
    <p class="center muted">No account or forgot your password? Ask your Admin.</p>`)
});
/* Accounts are created by the Admin, so these two pages just point there */
['register', 'forgot'].forEach(name => App.route(name, {
  title: 'Account help', bare: true,
  render: () => authLayout(`<h1>Ask your Admin</h1><p class="muted">The Admin creates accounts and resets passwords.</p>
    <p class="center muted"><a href="${App.url('login')}">Back to sign in</a></p>`)
}));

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
