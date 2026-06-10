/**
 * 使用 Canvas 在本地压缩图片
 */

const MAX_PIXELS = 4096 * 4096;
const MAX_CANVAS_SIDE = 8192;

const UNSUPPORTED_TYPES = new Set(['image/svg+xml']);
const UNSUPPORTED_EXT = /\.(svg|heic|heif)$/i;

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|tiff?)$/i;

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片加载失败，请换一张试试'));
    };
    img.src = url;
  });
}

function assertImageSize(width, height) {
  if (width * height > MAX_PIXELS) {
    throw new Error(`图片像素过多（${width}×${height}），请缩小后再试`);
  }
  const longest = Math.max(width, height);
  if (longest > MAX_CANVAS_SIDE) {
    throw new Error(`图片边长超过 ${MAX_CANVAS_SIDE}px，请缩小后再试`);
  }
}

/** 按最长边缩放 */
function calcSize(origWidth, origHeight, maxSide) {
  if (!maxSide) {
    return { width: origWidth, height: origHeight };
  }
  const longest = Math.max(origWidth, origHeight);
  if (longest <= maxSide) {
    return { width: origWidth, height: origHeight };
  }
  const ratio = maxSide / longest;
  return {
    width: Math.round(origWidth * ratio),
    height: Math.round(origHeight * ratio),
  };
}

/**
 * @param {File} file
 * @param {{ quality?: number, maxSide?: number, mimeType?: string }} options
 * @returns {Promise<{ blob: Blob, width: number, height: number }>}
 */
async function compressImage(file, options = {}) {
  const {
    quality = 0.8,
    maxSide = 0,
    mimeType = 'image/jpeg',
  } = options;

  const img = await loadImageFromFile(file);
  assertImageSize(img.width, img.height);

  const { width, height } = calcSize(img.width, img.height, maxSide);
  assertImageSize(width, height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器不支持 Canvas，无法压缩');
  }

  if (mimeType === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.drawImage(img, 0, 0, width, height);

  const q = mimeType === 'image/png' ? undefined : quality;

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('压缩失败'))),
      mimeType,
      q
    );
  });

  return { blob, width, height };
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function getExtension(mimeType) {
  const map = {
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/png': 'png',
  };
  return map[mimeType] || 'jpg';
}

function getFormatLabel(mimeType) {
  const map = {
    'image/jpeg': 'JPG',
    'image/webp': 'WebP',
    'image/png': 'PNG',
  };
  return map[mimeType] || 'JPG';
}

function buildOutputName(originalName, mimeType) {
  const base = originalName.replace(/\.[^.]+$/, '');
  return `${base}_compressed.${getExtension(mimeType)}`;
}

function isImageFile(file) {
  if (file.type && file.type.startsWith('image/')) return true;
  return IMAGE_EXT.test(file.name);
}

function isSupportedImageFile(file) {
  if (!isImageFile(file)) return false;
  if (file.type && UNSUPPORTED_TYPES.has(file.type)) return false;
  if (UNSUPPORTED_EXT.test(file.name)) return false;
  return true;
}

function isWithinPixelLimit(width, height) {
  return width > 0 && height > 0 && width * height <= MAX_PIXELS
    && Math.max(width, height) <= MAX_CANVAS_SIDE;
}
