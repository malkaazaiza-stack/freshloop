// Accessibility settings (Israeli Standard 5568 / WCAG AA): the accessibility
// menu, the user's display choices, and helpers for screen readers.
import { db, save } from './storage.js';
import { t } from './i18n.js';
import { icon } from './icons.js';
import { esc, openSheet } from './ui.js';

export const TEXT_SIZES = [100, 115, 130];
export const DEFAULT_A11Y = { textSize: 100, contrast: false, links: false, motion: false };

/** Keep only known settings with valid values (stored data may be old or edited by hand). */
export function normalizeA11y(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  return {
    textSize: TEXT_SIZES.includes(p.textSize) ? p.textSize : DEFAULT_A11Y.textSize,
    contrast: p.contrast === true,
    links: p.links === true,
    motion: p.motion === true,
  };
}

/** CSS classes for <html> that match the settings. */
export function a11yClasses(prefs) {
  const p = normalizeA11y(prefs);
  const out = [];
  if (p.textSize !== 100) out.push(`a11y-text-${p.textSize}`);
  if (p.contrast) out.push('a11y-contrast');
  if (p.links) out.push('a11y-links');
  if (p.motion) out.push('a11y-no-motion');
  return out;
}

export function getA11y() {
  return normalizeA11y(db().prefs.a11y);
}

export function setA11y(patch) {
  db().prefs.a11y = normalizeA11y({ ...getA11y(), ...patch });
  save();
  applyA11y();
}

export function applyA11y() {
  const root = document.documentElement;
  [...root.classList].filter((c) => c.startsWith('a11y-')).forEach((c) => root.classList.remove(c));
  root.classList.add(...a11yClasses(getA11y()));
}

/** True when the user asked for no animations, in the OS or in the accessibility menu. */
export function reduceMotion() {
  return getA11y().motion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Read a short message aloud with screen readers (polite live region). */
export function announce(message) {
  const el = document.getElementById('sr-announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => (el.textContent = message), 50);
}

/** The button that opens the accessibility menu. */
export function a11yButton(extraClass = '') {
  return `<button type="button" class="icon-btn a11y-btn ${extraClass}" data-a11y-open aria-haspopup="dialog">
    ${icon('a11y')}<span class="sr-only">${esc(t('a11y.menu'))}</span></button>`;
}

export function bindA11yButtons(root = document) {
  root.querySelectorAll('[data-a11y-open]').forEach((b) => b.addEventListener('click', openA11yMenu));
}

const toggleRow = (key, checked) => `
  <label class="setting">
    <span class="setting-text"><b>${esc(t(`a11y.${key}`))}</b><small>${esc(t(`a11y.${key}.sub`))}</small></span>
    <span class="switch"><input type="checkbox" role="switch" data-pref="${key}" ${checked ? 'checked' : ''}><i aria-hidden="true"></i></span>
  </label>`;

export function openA11yMenu() {
  openSheet(t('a11y.menu'), (body, close) => {
    const draw = () => {
      const p = getA11y();
      body.innerHTML = `
        <fieldset class="a11y-sizes">
          <legend>${esc(t('a11y.textSize'))}</legend>
          <div class="segmented">
            ${TEXT_SIZES.map(
              (n) => `<label><input type="radio" name="textSize" value="${n}" ${p.textSize === n ? 'checked' : ''}><span>${n}%</span></label>`,
            ).join('')}
          </div>
        </fieldset>
        ${toggleRow('contrast', p.contrast)}
        ${toggleRow('links', p.links)}
        ${toggleRow('motion', p.motion)}
        <button type="button" class="btn btn-secondary btn-block" data-act="reset">${esc(t('a11y.reset'))}</button>
        <a class="btn btn-ghost btn-block" href="#/accessibility" data-act="statement">${icon('file')}${esc(t('a11y.statement.link'))}</a>`;

      body.querySelectorAll('input[name="textSize"]').forEach((r) =>
        r.addEventListener('change', () => {
          setA11y({ textSize: Number(r.value) });
          announce(t('a11y.changed'));
        }),
      );
      body.querySelectorAll('[data-pref]').forEach((c) =>
        c.addEventListener('change', () => {
          setA11y({ [c.dataset.pref]: c.checked });
          announce(t('a11y.changed'));
        }),
      );
      body.querySelector('[data-act="reset"]').addEventListener('click', () => {
        setA11y(DEFAULT_A11Y);
        announce(t('a11y.resetDone'));
        draw();
        body.querySelector('input[name="textSize"]:checked')?.focus();
      });
      body.querySelector('[data-act="statement"]').addEventListener('click', close);
    };
    draw();
  });
}
