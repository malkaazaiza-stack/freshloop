// Account & settings: personal choice to receive notifications (spec §4), language, logout.
import { icon } from '../icons.js';
import { esc, toast } from '../ui.js';
import { t, getLang, setLang } from '../i18n.js';
import { currentUser, updateSettings, logout } from '../auth.js';
import { permissionState, requestPermission, runExpiryCheck } from '../notifications.js';
import { openA11yMenu } from '../a11y.js';
import { resetChat } from './assistant.js';
import { loadConfig, checkServer } from '../server-status.js';

export function render(el, { refresh, go }) {
  const user = currentUser();
  const perm = permissionState();

  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('profile.title'))}</h1></div></header>

    <section class="card profile-card">
      <div class="avatar big">${esc((user.name || user.email).charAt(0).toUpperCase())}</div>
      <div>
        <h2>${esc(user.name || t('profile.noName'))}</h2>
        <p class="muted" dir="ltr">${esc(user.email)}</p>
        <p class="muted small">${esc(t('profile.since', { d: new Date(user.createdAt).toLocaleDateString(getLang() === 'he' ? 'he-IL' : 'en-GB') }))}</p>
      </div>
    </section>

    <section class="card settings">
      <h3>${esc(t('profile.settings'))}</h3>
      <label class="setting">
        <span class="setting-ic">${icon('bell')}</span>
        <span class="setting-text"><b>${esc(t('profile.notif'))}</b><small>${esc(t('profile.notif.sub'))}</small></span>
        <span class="switch"><input type="checkbox" role="switch" data-act="notif" ${user.settings.notifications ? 'checked' : ''}><i aria-hidden="true"></i></span>
      </label>
      ${
        user.settings.notifications
          ? `<div class="perm-row">
               <span class="muted small">${esc(t(`perm.state.${perm}`))}</span>
               ${perm === 'default' ? `<button class="btn btn-small btn-secondary" data-act="perm">${esc(t('perm.allow'))}</button>` : ''}
             </div>`
          : ''
      }
      <label class="setting">
        <span class="setting-ic">${icon('globe')}</span>
        <span class="setting-text"><b>${esc(t('profile.lang'))}</b></span>
        <select data-act="lang">
          <option value="he" ${getLang() === 'he' ? 'selected' : ''}>עברית</option>
          <option value="en" ${getLang() === 'en' ? 'selected' : ''}>English</option>
        </select>
      </label>
    </section>

    <section class="card settings">
      <h3>${esc(t('a11y.title'))}</h3>
      <button type="button" class="setting setting-btn" data-act="a11y">
        <span class="setting-ic">${icon('a11y')}</span>
        <span class="setting-text"><b>${esc(t('a11y.menu'))}</b><small>${esc(t('a11y.menu.sub'))}</small></span>
        <span class="chev">${icon('chevron')}</span>
      </button>
      <a class="setting setting-btn" href="#/accessibility">
        <span class="setting-ic">${icon('file')}</span>
        <span class="setting-text"><b>${esc(t('a11y.statement.link'))}</b></span>
        <span class="chev">${icon('chevron')}</span>
      </a>
    </section>

    <section class="card about" data-server hidden>
      <h3>${icon('info')}${esc(t('server.title'))}</h3>
      <p class="muted" data-server-text role="status">${esc(t('server.checking'))}</p>
    </section>

    <section class="card about">
      <h3>${icon('info')}${esc(t('profile.about'))}</h3>
      <p class="muted">${esc(t('profile.about.text'))}</p>
    </section>

    <button class="btn btn-ghost btn-block danger-text" data-act="logout">${icon('logout')}${esc(t('profile.logout'))}</button>`;

  showServerStatus(el);

  el.querySelector('[data-act="notif"]').addEventListener('change', async (e) => {
    const on = e.target.checked;
    updateSettings({ notifications: on });
    if (on) {
      if (permissionState() === 'default') await requestPermission();
      runExpiryCheck();
    }
    toast(t(on ? 'profile.notif.on' : 'profile.notif.off'));
    refresh();
  });
  el.querySelector('[data-act="perm"]')?.addEventListener('click', async () => {
    await requestPermission();
    runExpiryCheck();
    refresh();
  });
  el.querySelector('[data-act="a11y"]').addEventListener('click', openA11yMenu);
  el.querySelector('[data-act="lang"]').addEventListener('change', (e) => setLang(e.target.value));
  el.querySelector('[data-act="logout"]').addEventListener('click', () => {
    resetChat(); // the next user must not see this chat
    logout();
    go('login');
  });
}

/** Fill the "Server" card; it stays hidden when the app has no backend (local use). */
async function showServerStatus(el) {
  const config = await loadConfig();
  if (!config) return;
  const card = el.querySelector('[data-server]');
  if (!card) return;
  card.hidden = false;
  const s = await checkServer(config);
  const text = card.querySelector('[data-server-text]');
  if (!text) return;
  text.textContent = `${t('server.env')}: ${s.env || '?'} · ${t(`server.${s.state}`)}${s.commit ? ` · ${s.commit}` : ''}`;
}
