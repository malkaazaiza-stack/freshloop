// Home dashboard (spec §11, MVP version): items needing attention,
// the inventory, and the main add / update actions.
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t } from '../i18n.js';
import { currentUser } from '../auth.js';
import { listItems, sortItems, countByStatus } from '../inventory.js';
import { itemStatus } from '../dates.js';
import { itemCard, bindItemCards, openAddItemSheet } from '../components.js';
import { permissionState, requestPermission, runExpiryCheck } from '../notifications.js';

export function render(el, { go, refresh }) {
  const user = currentUser();
  const now = new Date();
  const items = listItems();
  const c = countByStatus(items, now);
  const sorted = sortItems(items, now);
  const attention = sorted.filter((i) => ['check', 'soon'].includes(itemStatus(i, now)));
  const noDate = sorted.filter((i) => !i.expiryDate);
  const preview = sorted.filter((i) => !attention.includes(i)).slice(0, 4);

  const perm = permissionState();
  const showPermBanner = user.settings.notifications && perm === 'default';

  const hello = user.name ? t('home.hello', { name: user.name }) : t('home.helloAnon');

  el.innerHTML = `
    <section class="hero card-tint">
      <div class="hero-text">
        <h1>${esc(hello)}</h1>
        <p>${esc(attention.length ? t('home.sub.attention', { n: attention.length }) : items.length ? t('home.sub.ok') : t('home.sub.empty'))}</p>
      </div>
      <div class="stats">
        <a class="stat" href="#/inventory?f=all"><span class="stat-ic">${icon('box')}</span><b>${c.total}</b><span>${esc(t('home.stat.total'))}</span></a>
        <a class="stat stat-soon" href="#/inventory?f=soon"><span class="stat-ic">${icon('clock')}</span><b>${c.soon}</b><span>${esc(t('home.stat.soon'))}</span></a>
        <a class="stat stat-check" href="#/inventory?f=check"><span class="stat-ic">${icon('alert')}</span><b>${c.check}</b><span>${esc(t('home.stat.check'))}</span></a>
      </div>
    </section>

    ${
      showPermBanner
        ? `<section class="banner">${icon('bell')}<div><b>${esc(t('perm.title'))}</b><p>${esc(t('perm.sub'))}</p></div>
             <button class="btn btn-small btn-primary" data-act="perm">${esc(t('perm.allow'))}</button></section>`
        : ''
    }

    <section class="scan-cta">
      <div class="scan-cta-head">
        <span class="scan-cta-ic">${icon('receipt')}</span>
        <div><h2>${esc(t('home.scan.title'))}</h2><p>${esc(t('home.scan.sub'))}</p></div>
      </div>
      <div class="scan-cta-actions">
        <a class="btn btn-white" href="#/scan">${icon('camera')}${esc(t('home.scan.btn'))}</a>
        <button class="btn btn-outline-light" data-act="add">${icon('plus')}${esc(t('home.add.btn'))}</button>
      </div>
    </section>

    <a class="assistant-cta" href="#/assistant">
      <span class="assistant-cta-ic" aria-hidden="true">${icon('sparkle')}</span>
      <span class="assistant-cta-text"><b>${esc(t('assistant.title'))}</b><small>${esc(t('assistant.cta'))}</small></span>
      ${icon('chevron', 'chev')}
    </a>

    <section class="section">
      <header class="section-head">
        <h2>${icon('bell', 'title-ic')}${esc(t('home.attention'))}</h2>
        ${attention.length ? `<span class="count">${attention.length}</span>` : ''}
      </header>
      ${
        attention.length
          ? `<div class="list">${attention.map((i) => itemCard(i, now)).join('')}</div>`
          : `<div class="empty small">${icon('check')}<p>${esc(t('home.attention.none'))}</p></div>`
      }
    </section>

    ${
      noDate.length
        ? `<a class="nudge" href="#/inventory?f=nodate">${icon('calendar')}<span>${esc(t('home.nodate', { n: noDate.length }))}</span>${icon('chevron', 'chev')}</a>`
        : ''
    }

    <section class="section">
      <header class="section-head">
        <h2>${icon('box', 'title-ic')}${esc(t('home.inventory'))}</h2>
        ${items.length ? `<a class="link" href="#/inventory">${esc(t('home.viewAll', { n: items.length }))}</a>` : ''}
      </header>
      ${
        items.length
          ? preview.length
            ? `<div class="list">${preview.map((i) => itemCard(i, now)).join('')}</div>`
            : `<p class="muted pad">${esc(t('home.inventory.allAttention'))}</p>`
          : `<div class="empty">
               <div class="empty-ic">${icon('leaf')}</div>
               <h3>${esc(t('home.empty.title'))}</h3>
               <p>${esc(t('home.empty.sub'))}</p>
               <a class="btn btn-primary" href="#/scan">${icon('camera')}${esc(t('home.scan.btn'))}</a>
             </div>`
      }
    </section>`;

  bindItemCards(el);
  el.querySelector('[data-act="add"]').addEventListener('click', openAddItemSheet);
  el.querySelector('[data-act="perm"]')?.addEventListener('click', async () => {
    await requestPermission();
    runExpiryCheck();
    refresh();
  });
}
