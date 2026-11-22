// Notification centre: expiry reminders (spec §7).
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { currentUser } from '../auth.js';
import { listNotifications, notificationText, markAllRead, clearNotifications } from '../notifications.js';
import { getItem } from '../inventory.js';
import { openItemSheet } from '../components.js';

function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(getLang() === 'he' ? 'he' : 'en', { numeric: 'auto' });
  if (diff < 60) return rtf.format(0, 'second');
  if (diff < 3600) return rtf.format(-Math.floor(diff / 60), 'minute');
  if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), 'hour');
  return rtf.format(-Math.floor(diff / 86400), 'day');
}

export function render(el, { refresh, onBadge }) {
  const user = currentUser();
  const list = listNotifications();

  el.innerHTML = `
    <header class="page-head">
      <div><h1>${esc(t('alerts.title'))}</h1><p class="muted">${esc(t('alerts.sub'))}</p></div>
      ${list.length ? `<button class="btn btn-ghost btn-small" data-act="clear">${esc(t('alerts.clear'))}</button>` : ''}
    </header>
    ${
      !user.settings.notifications
        ? `<a class="banner banner-muted" href="#/profile">${icon('bell')}<div><b>${esc(t('alerts.off.title'))}</b><p>${esc(t('alerts.off.sub'))}</p></div>${icon('chevron', 'chev')}</a>`
        : ''
    }
    ${
      list.length
        ? `<div class="list">${list
            .map((n) => {
              const { title, body } = notificationText(n);
              const exists = !!getItem(n.itemId);
              return `
                <article class="notif ${n.read ? '' : 'unread'} notif-${n.kind}">
                  <span class="notif-ic">${icon(n.kind === 'soon' ? 'clock' : 'alert')}</span>
                  <div class="notif-main">
                    <h3>${esc(title)}</h3>
                    <p>${esc(body)}</p>
                    <div class="notif-foot">
                      <span class="muted small">${esc(timeAgo(n.createdAt))}</span>
                      ${
                        exists
                          ? `<button class="btn btn-small btn-secondary" data-open="${esc(n.itemId)}">${esc(t('alerts.check'))}</button>`
                          : `<span class="muted small">${esc(t('alerts.handled'))}</span>`
                      }
                    </div>
                  </div>
                </article>`;
            })
            .join('')}</div>`
        : `<div class="empty">
             <div class="empty-ic">${icon('bell')}</div>
             <h3>${esc(t('alerts.empty.title'))}</h3>
             <p>${esc(t('alerts.empty.sub'))}</p>
           </div>`
    }`;

  el.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openItemSheet(b.dataset.open, { check: true })));
  el.querySelector('[data-act="clear"]')?.addEventListener('click', () => {
    clearNotifications();
    refresh();
  });

  // Opening the alerts screen marks them as read (the highlight stays until next visit).
  markAllRead();
  onBadge();
}
