// Text recognition (OCR) for receipt photos, running fully in the browser
// with Tesseract.js (Hebrew + English). Spec §5: "OCR to identify product names".

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const LANGS = ['heb', 'eng'];
let loading = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT_URL;
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => {
      loading = null;
      reject(new Error('scan.err.load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('scan.err.image'));
    };
    img.src = url;
  });
}

/** Scale and convert to grayscale — improves OCR on phone photos. */
function prepareCanvas(source, width, height) {
  const longSide = Math.max(width, height);
  const scale = longSide > 2000 ? 2000 / longSide : width < 1000 ? 1000 / width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = imgData.data;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/** @returns {Promise<{canvas: HTMLCanvasElement, previewUrl: string}>} */
export async function imageFromFile(file) {
  const { img, url } = await loadImage(file);
  return { canvas: prepareCanvas(img, img.naturalWidth, img.naturalHeight), previewUrl: url };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(progress: number|null, status: string) => void} onProgress
 * @returns {Promise<string>} recognized text
 */
export async function recognize(canvas, onProgress = () => {}) {
  onProgress(null, 'loading');
  const Tesseract = await loadTesseract();
  const worker = await Tesseract.createWorker(LANGS, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(m.progress, 'recognizing');
      else onProgress(null, 'loading');
    },
  });
  try {
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  } finally {
    await worker.terminate();
  }
}

/** A generated receipt image so the scan flow can be tested without a real receipt. */
export function sampleReceiptCanvas() {
  const lines = [
    ['FRESH MARKET', ''],
    ['Branch: Campus 14/11/2026 18:53', ''],
    ['-----------------------------', ''],
    ['Milk 3% 1L', '6.90'],
    ['Whole wheat bread', '8.50'],
    ['Natural yogurt', '4.20'],
    ['Eggs L x12', '21.90'],
    ['Cherry tomatoes', '11.60'],
    ['White cheese 5%', '9.90'],
    ['Green onion', '5.30'],
    ['2 x Hummus 400g', '15.80'],
    ['-----------------------------', ''],
    ['SUBTOTAL', '84.10'],
    ['TOTAL', '84.10'],
    ['VISA ****1234', '84.10'],
    ['Thank you!', ''],
  ];
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 120 + lines.length * 46;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 30px "Courier New", monospace';
  lines.forEach(([label, price], i) => {
    const y = 80 + i * 46;
    ctx.textAlign = 'left';
    ctx.fillText(label, 40, y);
    if (price) {
      ctx.textAlign = 'right';
      ctx.fillText(price, canvas.width - 40, y);
    }
  });
  return canvas;
}
