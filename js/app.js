// App shell: hash router, top bar, bottom navigation, periodic expiry checks.
import { t, applyLang } from './i18n.js';
import { icon } from './icons.js';
import { esc, closeSheet } from './ui.js';
import { currentUser } from './auth.js';
import { reload } from './storage.js';
import { runExpiryCheck, unreadCount } from './notifications.js';
import * as authView from './views/auth.js';
import * as dashboard from './views/dashboard.js';
import * as inventory from './views/inventory.js';
import * as scan from './views/scan.js';
import * as alerts from './views/alerts.js';
import * as profile from './views/profile.js';

const ROUTES = { home: dashboard, inventory, scan, alerts, profile, login: authView, register: authView };
const PUBLIC = ['login', 'register'];
const NAV = [
  ['home', 'home'],
  ['inventory', 'box'],
  ['scan', 'scan'],
  ['alerts', 'bell'],
  ['profile', 'user'],
];

const viewEl = document.getElementById('view');
const topbarEl = document.getElementById('topbar');
const dockEl = document.getElementById('dock');
let lastRoute = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [route, query = ''] = raw.split('?');
  return { route: route || 'home', params: new URLSearchParams(query) };
}

export function go(route) {
  const target = `#/${route}`;
  if (location.hash === target) render();
  else location.hash = target;
}

function badgeHtml() {
  const n = unreadCount();
  return n ? `<span class="badge-dot">${n > 9 ? '9+' : n}</span>` : '';
}

function updateBadge() {
  document.querySelectorAll('[data-badge]').forEach((el) => (el.innerHTML = badgeHtml()));
}

function renderTopbar(route) {
  topbarEl.innerHTML = `
    <a class="brand-row" href="#/home" aria-label="FRESHLOOP">
      <span class="logo-mark">${icon('leaf')}</span>
      <span class="brand-text"><b>FRESHLOOP</b><small>${esc(t(`nav.${route}`))}</small></span>
    </a>
    <a class="icon-btn bell" href="#/alerts" aria-label="${esc(t('nav.alerts'))}">${icon('bell')}<span data-badge>${badgeHtml()}</span></a>`;
}

function renderDock(route) {
  dockEl.innerHTML = NAV.map(([r, ic]) => {
    const active = route === r ? 'active' : '';
    if (r === 'scan')
      return `<a class="dock-scan ${active}" href="#/scan" aria-label="${esc(t('nav.scan'))}">${icon('camera')}</a>`;
    return `<a class="dock-item ${active}" href="#/${r}" ${active ? 'aria-current="page"' : ''}>
      ${icon(ic)}<span>${esc(t(`nav.${r}`))}</span>${r === 'alerts' ? `<span data-badge>${badgeHtml()}</span>` : ''}</a>`;
  }).join('');
}

export function render() {
  const { route, params } = parseHash();
  const user = currentUser();
  applyLang();

  if (!ROUTES[route]) return go(user ? 'home' : 'login');
  if (!user && !PUBLIC.includes(route)) return go('login');
  if (user && PUBLIC.includes(route)) return go('home');

  document.body.classList.toggle('is-auth', !user);
  if (user) {
    runExpiryCheck();
    renderTopbar(route);
    renderDock(route);
  } else {
    topbarEl.innerHTML = '';
    dockEl.innerHTML = '';
  }

  ROUTES[route].render(viewEl, { route, params, go, refresh: render, onBadge: updateBadge });

  if (route !== lastRoute) {
    window.scrollTo(0, 0);
    closeSheet();
    lastRoute = route;
  }
}

window.addEventListener('hashchange', render);
window.addEventListener('fl:data', render);
window.addEventListener('fl:lang', render);
// Another tab changed the data → reload it.
window.addEventListener('storage', (e) => {
  if (e.key && e.key.startsWith('freshloop')) {
    reload();
    render();
  }
});

// Check expiry dates while the app is open (every minute) and when it returns to the foreground.
function periodicCheck() {
  if (!currentUser()) return;
  if (runExpiryCheck() > 0) {
    // Don't wipe forms that are being edited; only refresh passive screens.
    const { route } = parseHash();
    if (route === 'home' || route === 'alerts' || route === 'inventory') render();
    else updateBadge();
  }
}
setInterval(periodicCheck, 60_000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && periodicCheck());

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered', err));
}

render();
