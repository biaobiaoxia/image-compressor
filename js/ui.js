const $ = (sel) => document.querySelector(sel);

let emptyState;
let workspace;
let dropzone;
let fileInput;
let qualitySlider;
let maxWidthSelect;
let formatSelect;
let downloadBtn;
let originalImg;
let compressedImg;
let compare;
let compareBeforeWrap;
let compareDivider;
let originalSizeEl;
let compressedSizeEl;
let savingsStat;
let savingsSizeEl;
let statusText;
let statusFilename;
let previewFilename;
let previewMeta;
let formatTip;
let savingsBarWrap;
let savingsBar;
let savingsPct;

let currentFile = null;
let compressedBlob = null;
let outputWidth = 0;
let outputHeight = 0;
let lastOriginalUrl = null;
let lastCompressedUrl = null;
let comparePosition = 50;
let isDragging = false;
let compressTimer = null;
let compressSeq = 0;

function revokeOriginalUrl() {
  if (lastOriginalUrl) {
    URL.revokeObjectURL(lastOriginalUrl);
    lastOriginalUrl = null;
  }
}

function revokeCompressedUrl() {
  if (lastCompressedUrl) {
    URL.revokeObjectURL(lastCompressedUrl);
    lastCompressedUrl = null;
  }
}

function updateQualityLabel() {
  $('#qualityVal').textContent = `${qualitySlider.value}%`;
}

function syncCompareLayout() {
  if (!compare) return;
  compare.style.width = '';
  compare.style.height = '';
  syncBeforeImageSize();
}

function syncBeforeImageSize() {
  if (!compare) return;
  const w = compare.offsetWidth;
  const h = compare.offsetHeight;
  if (w < 1 || h < 1) return;
  originalImg.style.width = `${w}px`;
  originalImg.style.height = `${h}px`;
  originalImg.style.maxWidth = 'none';
}

function setComparePosition(percent) {
  comparePosition = Math.max(2, Math.min(98, percent));
  compareBeforeWrap.style.width = `${comparePosition}%`;
  compareDivider.style.left = `${comparePosition}%`;
  syncBeforeImageSize();
}

function initCompareSlider() {
  const onMove = (clientX) => {
    const rect = compare.getBoundingClientRect();
    const percent = ((clientX - rect.left) / rect.width) * 100;
    setComparePosition(percent);
  };

  compare.addEventListener('mousedown', (e) => {
    isDragging = true;
    onMove(e.clientX);
  });

  window.addEventListener('mousemove', (e) => {
    if (isDragging) onMove(e.clientX);
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
  });

  compare.addEventListener('touchstart', (e) => {
    isDragging = true;
    onMove(e.touches[0].clientX);
  }, { passive: true });

  compare.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    e.preventDefault();
    onMove(e.touches[0].clientX);
  }, { passive: false });

  compare.addEventListener('touchend', () => {
    isDragging = false;
  });
}

function showWorkspace() {
  emptyState.setAttribute('hidden', '');
  workspace.removeAttribute('hidden');
  const main = $('#main');
  main.classList.remove('main--landing');
  main.classList.add('main--workspace');
}

function showEmptyState() {
  compressSeq++;
  clearTimeout(compressTimer);
  emptyState.removeAttribute('hidden');
  workspace.setAttribute('hidden', '');
  const main = $('#main');
  main.classList.remove('main--workspace');
  main.classList.add('main--landing');
  currentFile = null;
  compressedBlob = null;
  revokeOriginalUrl();
  revokeCompressedUrl();
  originalImg.removeAttribute('src');
  compressedImg.removeAttribute('src');
  originalSizeEl.textContent = '—';
  compressedSizeEl.textContent = '—';
  compressedSizeEl.classList.remove('stat__value--loading');
  savingsStat.setAttribute('hidden', '');
  savingsBarWrap.setAttribute('hidden', '');
  savingsSizeEl.textContent = '—';
  savingsStat.classList.remove('stats-row--increase');
  savingsSizeEl.classList.remove('stat__value--warn');
  downloadBtn.disabled = true;
}

function updateSavings(originalBytes, compressedBytes) {
  const diff = originalBytes - compressedBytes;
  const pct = (diff / originalBytes) * 100;

  savingsStat.classList.remove('stats-row--increase');
  savingsSizeEl.classList.remove('stat__value--warn');

  if (diff >= 0) {
    savingsSizeEl.textContent = `${formatSize(diff)} (${pct.toFixed(1)}%)`;
    savingsPct.textContent = `${pct.toFixed(1)}%`;
    savingsBar.style.width = `${Math.min(100, pct)}%`;
  } else {
    const inc = Math.abs(pct);
    savingsSizeEl.textContent = `增大 ${formatSize(-diff)} (${inc.toFixed(1)}%)`;
    savingsPct.textContent = `+${inc.toFixed(1)}%`;
    savingsBar.style.width = '0%';
    savingsStat.classList.add('stats-row--increase');
    savingsSizeEl.classList.add('stat__value--warn');
  }

  savingsStat.removeAttribute('hidden');
  savingsBarWrap.removeAttribute('hidden');
}

function setCompressStatus(state) {
  statusText.classList.remove('preview-status__state--done', 'preview-status__state--error');
  if (state === 'compressing') {
    statusText.textContent = '正在压缩';
  } else if (state === 'done') {
    statusText.textContent = '已完成';
    statusText.classList.add('preview-status__state--done');
  } else {
    statusText.textContent = '压缩失败';
    statusText.classList.add('preview-status__state--error');
  }
}

function updatePreviewInfo(file) {
  statusFilename.textContent = file.name;
  previewFilename.textContent = file.name;
}

function updatePreviewMeta(width, height, mimeType) {
  outputWidth = width;
  outputHeight = height;
  previewMeta.textContent = `${width}×${height} · ${getFormatLabel(mimeType)}`;
}

function updateFormatTip() {
  if (!currentFile) {
    formatTip.setAttribute('hidden', '');
    return;
  }
  const isPngSource = currentFile.type === 'image/png' || /\.png$/i.test(currentFile.name);
  const isJpegOutput = formatSelect.value === 'image/jpeg';
  if (isPngSource && isJpegOutput) {
    formatTip.removeAttribute('hidden');
  } else {
    formatTip.setAttribute('hidden', '');
  }
}

function onOriginalImageLoad() {
  syncCompareLayout();
  requestAnimationFrame(syncCompareLayout);

  if (!originalImg.naturalWidth) return;

  if (!isWithinPixelLimit(originalImg.naturalWidth, originalImg.naturalHeight)) {
    setCompressStatus('error');
    compressedSizeEl.textContent = '图片尺寸过大';
    compressedSizeEl.classList.remove('stat__value--loading');
    downloadBtn.disabled = true;
    return;
  }

  if (!outputWidth) {
    updatePreviewMeta(
      originalImg.naturalWidth,
      originalImg.naturalHeight,
      formatSelect.value
    );
  }
}

function loadFile(file) {
  currentFile = file;
  outputWidth = 0;
  outputHeight = 0;
  compressSeq++;
  showWorkspace();

  revokeOriginalUrl();
  lastOriginalUrl = URL.createObjectURL(file);
  originalImg.src = lastOriginalUrl;
  compressedImg.src = lastOriginalUrl;

  updatePreviewInfo(file);
  setCompressStatus('compressing');
  previewMeta.textContent = '—';
  updateFormatTip();

  originalSizeEl.textContent = formatSize(file.size);
  compressedSizeEl.textContent = '压缩中…';
  compressedSizeEl.classList.add('stat__value--loading');
  savingsStat.setAttribute('hidden', '');
  savingsBarWrap.setAttribute('hidden', '');
  savingsStat.classList.remove('stats-row--increase');
  savingsSizeEl.classList.remove('stat__value--warn');
  downloadBtn.disabled = true;

  setComparePosition(50);
  requestAnimationFrame(syncCompareLayout);
  scheduleCompress();
}

function addFiles(newFiles) {
  const list = [...newFiles];
  const supported = list.filter(isSupportedImageFile);
  if (supported.length === 0) {
    if (list.some(isImageFile)) {
      window.alert('暂不支持 SVG / HEIC 等格式，请使用 JPG / PNG / WebP / GIF');
    }
    return;
  }
  loadFile(supported[0]);
}

function scheduleCompress() {
  clearTimeout(compressTimer);
  compressTimer = setTimeout(runCompress, 300);
}

async function runCompress() {
  if (!currentFile) return;

  const seq = ++compressSeq;

  setCompressStatus('compressing');
  compressedSizeEl.textContent = '压缩中…';
  compressedSizeEl.classList.add('stat__value--loading');
  savingsStat.setAttribute('hidden', '');
  savingsBarWrap.setAttribute('hidden', '');
  downloadBtn.disabled = true;

  try {
    const mimeType = formatSelect.value;
    const { blob, width, height } = await compressImage(currentFile, {
      quality: +qualitySlider.value / 100,
      maxSide: +maxWidthSelect.value,
      mimeType,
    });

    if (seq !== compressSeq) return;

    compressedBlob = blob;
    revokeCompressedUrl();
    lastCompressedUrl = URL.createObjectURL(blob);
    compressedImg.src = lastCompressedUrl;
    requestAnimationFrame(syncCompareLayout);

    compressedSizeEl.textContent = formatSize(blob.size);
    compressedSizeEl.classList.remove('stat__value--loading');
    updateSavings(currentFile.size, blob.size);
    updatePreviewMeta(width, height, mimeType);
    setCompressStatus('done');
    downloadBtn.disabled = false;
  } catch (err) {
    if (seq !== compressSeq) return;
    compressedSizeEl.textContent = err.message || '压缩失败';
    compressedSizeEl.classList.remove('stat__value--loading');
    savingsStat.setAttribute('hidden', '');
    savingsBarWrap.setAttribute('hidden', '');
    setCompressStatus('error');
    downloadBtn.disabled = true;
  }
}

function downloadCompressed() {
  if (!compressedBlob || !currentFile) return;
  const url = URL.createObjectURL(compressedBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = buildOutputName(currentFile.name, formatSelect.value);
  a.click();
  URL.revokeObjectURL(url);
}

function init() {
  emptyState = $('#emptyState');
  workspace = $('#workspace');
  dropzone = $('#dropzone');
  fileInput = $('#fileInput');
  qualitySlider = $('#quality');
  maxWidthSelect = $('#maxWidth');
  formatSelect = $('#format');
  downloadBtn = $('#downloadBtn');
  originalImg = $('#originalImg');
  compressedImg = $('#compressedImg');
  compare = $('#compare');
  compareBeforeWrap = $('#compareBeforeWrap');
  compareDivider = $('#compareDivider');
  originalSizeEl = $('#originalSize');
  compressedSizeEl = $('#compressedSize');
  savingsStat = $('#savingsStat');
  savingsSizeEl = $('#savingsSize');
  statusText = $('#statusText');
  statusFilename = $('#statusFilename');
  previewFilename = $('#previewFilename');
  previewMeta = $('#previewMeta');
  formatTip = $('#formatTip');
  savingsBarWrap = $('#savingsBarWrap');
  savingsBar = $('#savingsBar');
  savingsPct = $('#savingsPct');

  initCompareSlider();
  setComparePosition(50);
  window.addEventListener('resize', syncCompareLayout);
  originalImg.addEventListener('load', onOriginalImageLoad);
  compressedImg.addEventListener('load', syncBeforeImageSize);

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    addFiles(e.dataTransfer.files);
  });

  workspace.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  workspace.addEventListener('drop', (e) => {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) addFiles(e.target.files);
    e.target.value = '';
  });

  qualitySlider.addEventListener('input', () => {
    updateQualityLabel();
    scheduleCompress();
  });

  maxWidthSelect.addEventListener('change', scheduleCompress);
  formatSelect.addEventListener('change', () => {
    updateFormatTip();
    if (outputWidth) {
      updatePreviewMeta(outputWidth, outputHeight, formatSelect.value);
    }
    scheduleCompress();
  });

  downloadBtn.addEventListener('click', downloadCompressed);

  $('#brandLink').addEventListener('click', (e) => {
    e.preventDefault();
    showEmptyState();
  });

  $('#main').classList.add('main--landing');
  updateQualityLabel();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
