// Receipt scanning flow (spec §5, §15.2–15.5):
// photo → OCR → recognized items shown for review → user fixes / removes / adds
// items and enters expiry dates → only after confirmation are they added.
import { icon } from '../icons.js';
import { esc, toast, formatMoney } from '../ui.js';
import { t } from '../i18n.js';
import { UNITS, addItems, addReceipt, normalizeItem } from '../inventory.js';
import { parseReceipt } from '../receipt-parser.js';
import { imageFromFile, recognize, sampleReceiptCanvas } from '../ocr.js';
import { uid } from '../storage.js';

const fresh = () => ({
  step: 'pick', // pick | processing | review
  previewUrl: null,
  progress: 0,
  status: 'loading',
  rows: [],
  rawText: '',
  total: null,
  recognized: 0,
  startedAt: null,
  mode: 'receipt', // receipt | manual
  error: null,
  runId: 0,
});
let S = fresh();

function newRow(fields = {}, origin = 'manual') {
  const row = { key: uid(), origin, name: '', quantity: 1, unit: 'pcs', price: '', expiryDate: '', dateType: 'use_by', ...fields };
  row.orig = { name: row.name, quantity: row.quantity, price: row.price };
  return row;
}

export function render(el, ctx) {
  if (S.step === 'processing') return renderProcessing(el, ctx);
  if (S.step === 'review') return renderReview(el, ctx);
  return renderPick(el, ctx);
}

function renderPick(el, ctx) {
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('scan.title'))}</h1><p class="muted">${esc(t('scan.sub'))}</p></div></header>
    ${S.error ? `<p class="info info-danger">${icon('alert')}<span>${esc(t(S.error))}</span></p>` : ''}
    <section class="scan-stage">
      <div class="frame">
        <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
        <div class="frame-inner">${icon('receipt', 'frame-ic')}<p>${esc(t('scan.frame'))}</p></div>
      </div>
      <div class="scan-actions">
        <label class="btn btn-primary btn-block btn-lg">${icon('camera')}${esc(t('scan.take'))}
          <input type="file" accept="image/*" capture="environment" hidden data-file></label>
        <label class="btn btn-secondary btn-block">${icon('image')}${esc(t('scan.gallery'))}
          <input type="file" accept="image/*" hidden data-file></label>
      </div>
    </section>
    <div class="tips">
      <p>${icon('info')}${esc(t('scan.tip'))}</p>
    </div>
    <div class="alt-actions">
      <button class="btn btn-ghost" data-act="manual">${icon('edit')}${esc(t('scan.manual'))}</button>
      <button class="btn btn-ghost" data-act="sample">${icon('file')}${esc(t('scan.sample'))}</button>
    </div>`;

  el.querySelectorAll('[data-file]').forEach((inp) =>
    inp.addEventListener('change', async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const { canvas, previewUrl } = await imageFromFile(file);
        startOcr(canvas, previewUrl, ctx);
      } catch (err) {
        S.error = err.message;
        ctx.refresh();
      }
    }),
  );
  el.querySelector('[data-act="sample"]').addEventListener('click', () => {
    const canvas = sampleReceiptCanvas();
    startOcr(canvas, canvas.toDataURL('image/png'), ctx);
  });
  el.querySelector('[data-act="manual"]').addEventListener('click', () => {
    S = { ...fresh(), step: 'review', mode: 'manual', startedAt: Date.now(), rows: [newRow()] };
    ctx.refresh();
  });
}

async function startOcr(canvas, previewUrl, ctx) {
  const runId = Date.now();
  S = { ...fresh(), step: 'processing', previewUrl, startedAt: Date.now(), runId };
  ctx.refresh();
  try {
    const text = await recognize(canvas, (progress, status) => {
      if (S.runId !== runId) return;
      S.status = status;
      if (progress != null) S.progress = progress;
      updateProgress();
    });
    if (S.runId !== runId) return; // cancelled
    const { items, total } = parseReceipt(text);
    S.rawText = text;
    S.total = total;
    S.recognized = items.length;
    S.rows = items.map((i) => newRow({ name: i.name, quantity: i.quantity, unit: i.unit, price: i.price }, 'ocr'));
    S.step = 'review';
  } catch (err) {
    if (S.runId !== runId) return;
    console.error(err);
    S = { ...fresh(), error: err.message?.startsWith('scan.') ? err.message : 'scan.err.ocr' };
  }
  if (location.hash.startsWith('#/scan')) ctx.refresh();
}

function updateProgress() {
  const bar = document.querySelector('[data-progress]');
  const label = document.querySelector('[data-status]');
  if (bar) bar.style.width = `${Math.round(S.progress * 100)}%`;
  if (label) label.textContent = S.status === 'recognizing' ? t('scan.reading', { p: Math.round(S.progress * 100) }) : t('scan.loading');
}

function renderProcessing(el, ctx) {
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('scan.processing'))}</h1><p class="muted">${esc(t('scan.processing.sub'))}</p></div></header>
    <section class="processing">
      <div class="receipt-preview">
        ${S.previewUrl ? `<img src="${esc(S.previewUrl)}" alt="">` : ''}
        <div class="scanline"></div>
      </div>
      <div class="progress"><div class="progress-bar" data-progress></div></div>
      <p class="muted center" data-status></p>
      <button class="btn btn-ghost btn-block" data-act="cancel">${esc(t('common.cancel'))}</button>
    </section>`;
  updateProgress();
  el.querySelector('[data-act="cancel"]').addEventListener('click', () => {
    S = fresh();
    ctx.refresh();
  });
}

function rowHtml(r, idx) {
  return `
    <article class="review-row" data-key="${esc(r.key)}">
      <div class="review-row-head">
        <span class="row-num">${idx + 1}</span>
        <input class="row-name" data-f="name" value="${esc(r.name)}" placeholder="${esc(t('item.name.ph'))}" aria-label="${esc(t('item.name'))}">
        <button class="icon-btn danger" data-remove aria-label="${esc(t('scan.remove'))}" title="${esc(t('scan.remove'))}">${icon('trash')}</button>
      </div>
      <div class="review-grid">
        <label class="field sm"><span>${esc(t('item.quantity'))}</span>
          <input data-f="quantity" type="number" inputmode="decimal" min="0" step="any" value="${esc(r.quantity)}"></label>
        <label class="field sm"><span>${esc(t('item.unit'))}</span>
          <select data-f="unit">${UNITS.map((u) => `<option value="${u}" ${u === r.unit ? 'selected' : ''}>${esc(t(`unit.${u}`))}</option>`).join('')}</select></label>
        <label class="field sm"><span>${esc(t('item.price'))}</span>
          <input data-f="price" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(r.price)}" placeholder="₪"></label>
      </div>
      <div class="review-grid two">
        <label class="field sm"><span>${esc(t('item.expiry'))}</span>
          <input data-f="expiryDate" type="date" value="${esc(r.expiryDate)}"></label>
        <label class="field sm"><span>${esc(t('item.dateType'))}</span>
          <select data-f="dateType">
            <option value="use_by" ${r.dateType === 'use_by' ? 'selected' : ''}>${esc(t('dateType.use_by'))}</option>
            <option value="best_before" ${r.dateType === 'best_before' ? 'selected' : ''}>${esc(t('dateType.best_before'))}</option>
          </select></label>
      </div>
    </article>`;
}

function renderReview(el, ctx) {
  const isManual = S.mode === 'manual';
  const withDate = S.rows.filter((r) => r.expiryDate).length;
  el.innerHTML = `
    <header class="page-head">
      <div>
        <h1>${esc(t(isManual ? 'scan.manual.title' : 'scan.review.title'))}</h1>
        <p class="muted">${esc(isManual ? t('scan.manual.sub') : t('scan.review.sub', { n: S.recognized }))}</p>
      </div>
    </header>

    ${
      !isManual
        ? `<section class="review-summary">
             ${S.previewUrl ? `<img src="${esc(S.previewUrl)}" alt="">` : ''}
             <div>
               <b>${esc(t('scan.found', { n: S.recognized }))}</b>
               ${S.total != null ? `<span class="muted">${esc(t('scan.total', { v: formatMoney(S.total) }))}</span>` : ''}
               <span class="muted">${esc(t('scan.review.hint'))}</span>
             </div>
           </section>`
        : ''
    }

    ${
      !isManual && !S.recognized
        ? `<p class="info info-warn">${icon('alert')}<span>${esc(t('scan.none'))}</span></p>`
        : ''
    }

    <p class="info info-muted">${icon('calendar')}<span>${esc(t('scan.dates.hint'))}</span></p>

    <div class="review-list" data-rows>${S.rows.map(rowHtml).join('')}</div>

    <button class="btn btn-dashed btn-block" data-act="addRow">${icon('plus')}${esc(t('scan.addRow'))}</button>

    ${
      S.rawText
        ? `<details class="raw"><summary>${esc(t('scan.raw'))}</summary><pre dir="auto">${esc(S.rawText)}</pre></details>`
        : ''
    }

    <div class="sticky-actions">
      <button class="btn btn-ghost" data-act="restart">${esc(t('scan.restart'))}</button>
      <button class="btn btn-primary grow" data-act="confirm" ${S.rows.length ? '' : 'disabled'}>
        ${icon('check')}${esc(t('scan.confirm', { n: S.rows.length }))}</button>
    </div>
    <p class="muted center small">${esc(t('scan.withDate', { n: withDate, total: S.rows.length }))}</p>`;

  const rowsEl = el.querySelector('[data-rows]');
  rowsEl.addEventListener('input', onRowInput);
  rowsEl.addEventListener('change', onRowInput);
  rowsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    const key = btn.closest('[data-key]').dataset.key;
    S.rows = S.rows.filter((r) => r.key !== key);
    ctx.refresh();
  });

  el.querySelector('[data-act="addRow"]').addEventListener('click', () => {
    S.rows.push(newRow());
    ctx.refresh();
    const inputs = document.querySelectorAll('.row-name');
    inputs[inputs.length - 1]?.focus();
  });
  el.querySelector('[data-act="restart"]').addEventListener('click', () => {
    S = fresh();
    ctx.refresh();
  });
  el.querySelector('[data-act="confirm"]').addEventListener('click', () => confirm(el, ctx));
}

function onRowInput(e) {
  const f = e.target.dataset.f;
  if (!f) return;
  const row = S.rows.find((r) => r.key === e.target.closest('[data-key]').dataset.key);
  if (!row) return;
  row[f] = e.target.value;
  e.target.classList.remove('invalid');
  if (f === 'expiryDate' || e.type === 'change') {
    const n = S.rows.filter((r) => r.expiryDate).length;
    const note = document.querySelector('.sticky-actions + .small');
    if (note) note.textContent = t('scan.withDate', { n, total: S.rows.length });
  }
}

function confirm(el, ctx) {
  const missing = S.rows.filter((r) => !String(r.name).trim());
  if (missing.length) {
    missing.forEach((r) => el.querySelector(`[data-key="${r.key}"] .row-name`)?.classList.add('invalid'));
    el.querySelector('.invalid')?.focus();
    toast(t('scan.err.names'), 'info');
    return;
  }
  const receiptId = S.mode === 'receipt' ? uid() : null;
  const added = addItems(S.rows, { source: S.mode === 'receipt' ? 'receipt' : 'manual', receiptId });

  if (S.mode === 'receipt') {
    // Kept for the pilot's success metrics (spec §18): confirmation time & recognition accuracy.
    const ocrRows = S.rows.filter((r) => r.origin === 'ocr');
    const edited = ocrRows.filter((r) => {
      const n = normalizeItem(r);
      return n.name !== String(r.orig.name).trim() || n.quantity !== Number(r.orig.quantity) || n.price !== (r.orig.price === '' ? null : Number(r.orig.price));
    }).length;
    addReceipt({
      id: receiptId,
      scannedAt: new Date(S.startedAt).toISOString(),
      confirmedAt: new Date().toISOString(),
      reviewSeconds: Math.round((Date.now() - S.startedAt) / 1000),
      recognized: S.recognized,
      removed: S.recognized - ocrRows.length,
      edited,
      addedManually: S.rows.length - ocrRows.length,
      itemsAdded: added.length,
      total: S.total,
    });
  }
  S = fresh();
  toast(t('scan.added', { n: added.length }));
  ctx.go('inventory');
}
