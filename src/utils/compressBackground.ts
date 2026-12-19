export const ALLOWED_BG_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_BG_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const DISALLOWED_BG_EXTENSIONS = /\.(svg|svgz|html?|xhtml|gif|bmp|ico|tiff?|avif)$/i;

export const MAX_RAW_BG_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_LONGEST_EDGE_HD = 1920;
export const FALLBACK_LONGEST_EDGE_HD = 1600;
export const SKIP_REENCODE_MAX_BYTES = 250 * 1024; // 250 KB

export interface BackgroundCompressionOptions {
  /** Soft target bytes before stepping quality gently downward (0.86 -> 0.82 -> 0.78 -> 0.74). */
  softTargetBytes?: number;
  /** Hard ceiling before stepping longest edge down once to 1600px at q=0.78. */
  hardCeilingBytes?: number;
}

export interface CompressedBackgroundResult {
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
  skippedReencode: boolean;
}

export function validateCustomBackgroundFile(file: File): string | null {
  if (!file) {
    return 'Please choose a JPEG, PNG, or WebP image.';
  }

  const name = (file.name || '').trim();
  const mime = (file.type || '').trim().toLowerCase();

  if (DISALLOWED_BG_EXTENSIONS.test(name) || mime.includes('svg') || mime.includes('html') || mime === 'image/gif') {
    return 'Unsupported format. Please upload a JPG, PNG, or WebP image.';
  }

  const hasValidMime = mime ? ALLOWED_BG_MIME_TYPES.has(mime) : false;
  const hasValidExt = ALLOWED_BG_EXTENSIONS.test(name);

  if (!hasValidMime || (name && !hasValidExt && !mime)) {
    return 'Unsupported format. Please upload a JPG, PNG, or WebP image.';
  }

  if (file.size <= 0) {
    return 'Selected image file appears to be empty.';
  }

  if (file.size > MAX_RAW_BG_BYTES) {
    return 'Image is too large. Please choose a file under 15 MB.';
  }

  return null;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatCompressionSummary(result: CompressedBackgroundResult): string {
  const formatLabel = result.mimeType === 'image/webp' ? 'WebP' : 'JPG';
  return `${formatBytesCompact(result.originalBytes)} → ${formatBytesCompact(result.compressedBytes)} · ${formatLabel} HD`;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // ignore
            }
          },
        };
      }
      bitmap.close();
    } catch {
      // Fall back to HTMLImageElement decoding below
    }
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode image file.'));
      image.src = tempUrl;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      URL.revokeObjectURL(tempUrl);
      throw new Error('Selected image has invalid dimensions.');
    }
    return {
      source: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(tempUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(tempUrl);
    throw err;
  }
}

function renderToCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxLongestEdge: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const longest = Math.max(srcWidth, srcHeight);
  const scale = longest > maxLongestEdge ? maxLongestEdge / longest : 1; // never upscale
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering context is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  return { canvas, width: targetWidth, height: targetHeight };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeAdaptiveQuality(
  canvas: HTMLCanvasElement,
  preferredMime: 'image/webp' | 'image/jpeg',
  softTargetBytes: number
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> {
  const qualities = [0.86, 0.82, 0.78, 0.74];
  let bestBlob: Blob | null = null;
  let actualMime: 'image/webp' | 'image/jpeg' = preferredMime;

  for (let i = 0; i < qualities.length; i += 1) {
    const q = qualities[i];
    let blob = await canvasToBlob(canvas, actualMime, q);

    // If browser doesn't support WebP encoding, fall back cleanly to JPEG once
    if (i === 0 && actualMime === 'image/webp' && (!blob || blob.type !== 'image/webp')) {
      actualMime = 'image/jpeg';
      blob = await canvasToBlob(canvas, actualMime, q);
    }

    if (!blob) continue;
    bestBlob = blob;

    if (blob.size <= softTargetBytes) {
      return { blob, mimeType: actualMime };
    }
  }

  if (!bestBlob) {
    throw new Error('Could not compress selected image.');
  }

  return { blob: bestBlob, mimeType: actualMime };
}

/**
 * Compresses a Custom Background image into crisp Full HD WebP (stripping EXIF metadata)
 * with adaptive quality (0.86 -> 0.82 -> 0.78 -> 0.74) and optional 1600px ceiling fallback.
 */
export async function compressBackgroundImage(
  file: File,
  options: BackgroundCompressionOptions = {}
): Promise<CompressedBackgroundResult> {
  const validationError = validateCustomBackgroundFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const softTargetBytes = options.softTargetBytes ?? 300 * 1024;
  const hardCeilingBytes = options.hardCeilingBytes ?? 600 * 1024;

  const decoded = await decodeImageFile(file);
  try {
    const { width, height } = decoded;
    const longest = Math.max(width, height);
    const inputMime = (file.type || '').trim().toLowerCase();

    // Preserve already-optimized small WebP uploads untouched
    if (
      inputMime === 'image/webp' &&
      longest <= MAX_LONGEST_EDGE_HD &&
      file.size <= SKIP_REENCODE_MAX_BYTES
    ) {
      return {
        blob: file,
        width,
        height,
        originalBytes: file.size,
        compressedBytes: file.size,
        mimeType: 'image/webp',
        skippedReencode: true,
      };
    }

    const hdCanvas = renderToCanvas(decoded.source, width, height, MAX_LONGEST_EDGE_HD);
    let encoded = await encodeAdaptiveQuality(hdCanvas.canvas, 'image/webp', softTargetBytes);
    let outWidth = hdCanvas.width;
    let outHeight = hdCanvas.height;

    // Very noisy photos over hard ceiling gently resize longest edge to 1600px at quality 0.78
    if (encoded.blob.size > hardCeilingBytes && Math.max(outWidth, outHeight) > FALLBACK_LONGEST_EDGE_HD) {
      const fallbackCanvas = renderToCanvas(decoded.source, width, height, FALLBACK_LONGEST_EDGE_HD);
      let fallbackBlob = await canvasToBlob(fallbackCanvas.canvas, encoded.mimeType, 0.78);
      if (fallbackBlob && fallbackBlob.type !== encoded.mimeType && encoded.mimeType === 'image/webp') {
        fallbackBlob = await canvasToBlob(fallbackCanvas.canvas, 'image/jpeg', 0.78);
      }
      if (fallbackBlob && fallbackBlob.size < encoded.blob.size) {
        encoded = {
          blob: fallbackBlob,
          mimeType: fallbackBlob.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
        };
        outWidth = fallbackCanvas.width;
        outHeight = fallbackCanvas.height;
      }
    }

    return {
      blob: encoded.blob,
      width: outWidth,
      height: outHeight,
      originalBytes: file.size,
      compressedBytes: encoded.blob.size,
      mimeType: encoded.mimeType,
      skippedReencode: false,
    };
  } finally {
    decoded.cleanup();
  }
}
