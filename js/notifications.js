// Expiry notifications (spec §7, §15.8):
//  • 3 days before a verified expiry date → reminder asking to check how much is left
//  • on the expiry day → second notification, item shows status "Needs check"
//  • items are never deleted automatically
//  • only for users who chose to receive notifications
import { userData, save, uid } from './storage.js';
import { currentUser } from './auth.js';
import { daysUntil, SOON_DAYS } from './dates.js';
import { t } from './i18n.js';

/** Pure: which notifications should fire now for these items. */
export function dueNotifications(items, now = new Date()) {
  const due = [];
  for (const item of items) {
    // MVP: reminders are based on dates the user entered or confirmed (spec §7).
    if (!item.expiryDate || item.dateSource !== 'user') continue;
    const days = daysUntil(item.expiryDate, now);
    const sent = item.notified || {};
    if (days <= 0) {
      if (!sent.today) due.push({ item, kind: 'today', days });
    } else if (days <= SOON_DAYS) {
      if (!sent.soon) due.push({ item, kind: 'soon', days });
    }
  }
  return due;
}

export function notificationText(n) {
  if (n.kind === 'soon') {
    return {
      title: t('notif.soon.title', { name: n.itemName }),
      body: t(n.days === 1 ? 'notif.soon.body1' : 'notif.soon.body', { name: n.itemName, n: n.days }),
    };
  }
  return {
    title: t(n.days < 0 ? 'notif.past.title' : 'notif.today.title', { name: n.itemName }),
    body: t('notif.today.body', { name: n.itemName }),
  };
}

function showSystemNotification(n) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const { title, body } = notificationText(n);
  const opts = { body, tag: `${n.itemId}-${n.kind}`, icon: 'icons/icon.svg', badge: 'icons/icon.svg', data: { itemId: n.itemId } };
  const fallback = () => {
    try { new Notification(title, opts); } catch { /* some mobile browsers only allow SW notifications */ }
  };
  if (navigator.serviceWorker?.getRegistration) {
    navigator.serviceWorker.getRegistration().then((reg) => (reg ? reg.showNotification(title, opts) : fallback())).catch(fallback);
  } else fallback();
}

/** Check the inventory and create notifications. Returns how many were created. */
export function runExpiryCheck(now = new Date()) {
  const user = currentUser();
  if (!user || !user.settings?.notifications) return 0;
  const data = userData(user.id);
  const due = dueNotifications(data.items, now);
  for (const { item, kind, days } of due) {
    const n = { id: uid(), itemId: item.id, itemName: item.name, kind, days, createdAt: now.toISOString(), read: false };
    data.notifications.unshift(n);
    item.notified = { ...(item.notified || {}), [kind]: true };
    if (kind === 'today') item.notified.soon = true;
    showSystemNotification(n);
  }
  if (due.length) {
    data.notifications = data.notifications.slice(0, 100);
    save();
  }
  return due.length;
}

export function listNotifications() {
  const user = currentUser();
  return user ? userData(user.id).notifications : [];
}

export function unreadCount() {
  return listNotifications().filter((n) => !n.read).length;
}

export function markAllRead() {
  const list = listNotifications();
  if (!list.some((n) => !n.read)) return;
  list.forEach((n) => (n.read = true));
  save();
}

export function clearNotifications() {
  const user = currentUser();
  if (!user) return;
  userData(user.id).notifications = [];
  save();
}

export function permissionState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function requestPermission() {
  if (!('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}
