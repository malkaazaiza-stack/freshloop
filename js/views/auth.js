// Login & registration screens (email + password — spec §4 / §15.1).
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t, getLang, setLang } from '../i18n.js';
import { login, register } from '../auth.js';
import { a11yButton, bindA11yButtons } from '../a11y.js';

export function render(el, { route, go }) {
  const isRegister = route === 'register';
  el.innerHTML = `
    <div class="auth">
      <div class="auth-lang">
        ${a11yButton()}
        <button class="lang-btn" data-lang="${getLang() === 'he' ? 'en' : 'he'}">${icon('globe')}${getLang() === 'he' ? 'English' : 'עברית'}</button>
      </div>
      <div class="auth-hero">
        <div class="logo-mark big" aria-hidden="true">${icon('leaf')}</div>
        <h1 class="brand">FRESHLOOP</h1>
        <p>${esc(t('auth.tagline'))}</p>
      </div>
      <form class="card auth-card form" novalidate>
        <h2>${esc(t(isRegister ? 'auth.register.title' : 'auth.login.title'))}</h2>
        <p class="muted">${esc(t(isRegister ? 'auth.register.sub' : 'auth.login.sub'))}</p>
        ${
          isRegister
            ? `<label class="field"><span>${esc(t('auth.name'))} <em>${esc(t('common.optional'))}</em></span>
                 <input name="name" autocomplete="given-name" maxlength="40"></label>`
            : ''
        }
        <label class="field"><span>${esc(t('auth.email'))}</span>
          <input name="email" type="email" inputmode="email" autocomplete="email" required dir="ltr"></label>
        <label class="field"><span>${esc(t('auth.password'))}</span>
          <input name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" required dir="ltr">
          ${isRegister ? `<small class="muted">${esc(t('auth.password.hint'))}</small>` : ''}</label>
        ${
          isRegister
            ? `<label class="field"><span>${esc(t('auth.confirm'))}</span>
                 <input name="confirm" type="password" autocomplete="new-password" required dir="ltr"></label>
               <label class="check-row"><input type="checkbox" name="notifications" checked>
                 <span>${esc(t('auth.notifications'))}</span></label>`
            : ''
        }
        <p class="form-error" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">${esc(t(isRegister ? 'auth.register.submit' : 'auth.login.submit'))}</button>
        <p class="auth-switch">${esc(t(isRegister ? 'auth.haveAccount' : 'auth.noAccount'))}
          <a href="#/${isRegister ? 'login' : 'register'}">${esc(t(isRegister ? 'auth.login.link' : 'auth.register.link'))}</a></p>
      </form>
      <p class="auth-note">${icon('shield')}${esc(t('auth.localNote'))}</p>
      <p class="auth-note"><a class="text-link" href="#/accessibility">${esc(t('a11y.statement.link'))}</a></p>
    </div>`;

  bindA11yButtons(el);
  el.querySelector('[data-lang]').addEventListener('click', (e) => {
    setLang(e.currentTarget.dataset.lang);
  });

  const form = el.querySelector('form');
  const errorEl = form.querySelector('.form-error');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form).entries());
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    errorEl.hidden = true;
    // Let the button repaint before hashing.
    setTimeout(() => {
      try {
        if (isRegister) register({ ...f, notifications: !!f.notifications });
        else login(f.email, f.password);
        go('home');
      } catch (err) {
        errorEl.textContent = t(err.message);
        errorEl.hidden = false;
        btn.disabled = false;
      }
    }, 30);
  });
}
