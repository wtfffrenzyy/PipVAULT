import { estimateDataUrlBytes } from './screenshots';

export interface CompressedScreenshotResult {
  dataUrl: string;
  bytes: number;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

export interface CompressScreenshotOptions {
  /** Maximum target byte size (defaults to 60 KB = 61,440 bytes). */
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 60 * 1024; // 60 KB

let cachedPreferredMime: 'image/webp' | 'image/jpeg' | null = null;

function getPreferredMimeType(): 'image/webp' | 'image/jpeg' {
  if (cachedPreferredMime) return cachedPreferredMime;
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    const probe = testCanvas.toDataURL('image/webp', 0.8);
    cachedPreferredMime = probe.startsWith('data:image/webp')
      ? 'image/webp'
      : 'image/jpeg';
  } catch {
    cachedPreferredMime = 'image/jpeg';
  }
  return cachedPreferredMime;
}

function loadSourceImage(
  input: File | Blob | string | HTMLCanvasElement
): Promise<{
  source: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (input instanceof HTMLCanvasElement) {
    return Promise.resolve({
      source: input,
      width: input.width,
      height: input.height,
      cleanup: () => {},
    });
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl: string | null = null;

    const cleanup = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    };

    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup,
      });
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Failed to load screenshot image for compression.'));
    };

    if (typeof input === 'string') {
      if (input.startsWith('http://') || input.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.src = input;
    } else {
      objectUrl = URL.createObjectURL(input);
      img.src = objectUrl;
    }
  });
}

function renderResizedCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  srcWidth: number,
  srcHeight: number,
  maxEdge: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const longest = Math.max(srcWidth, srcHeight, 1);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for screenshot compression.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  return { canvas, width, height };
}

/**
 * Compresses any uploaded or cropped screenshot into a crisp, low-storage
 * WebP (with automatic JPEG fallback) strictly targeting <= 60 KB while
 * keeping TradingView candlesticks and price labels sharp.
 *
 * Pass 1: longest edge <= 1280px, quality 0.78 -> 0.68 -> 0.58 -> 0.48 -> 0.40
 * Pass 2: if > 60 KB, scale down to 1024px, quality 0.64 -> 0.54 -> 0.46 -> 0.40
 * Pass 3: if > 60 KB, scale down to 860px, quality 0.45 -> 0.40 -> 0.36
 * Pass 4 (safety): if still > 60 KB on ultra-dense imagery, 720px -> 600px
 */
export async function compressScreenshot(
  input: File | Blob | string | HTMLCanvasElement,
  options?: CompressScreenshotOptions
): Promise<CompressedScreenshotResult> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const mimeType = getPreferredMimeType();

  const loaded = await loadSourceImage(input);
  try {
    const passes: Array<{ maxEdge: number; qualities: number[] }> = [
      { maxEdge: 1280, qualities: [0.78, 0.68, 0.58, 0.48, 0.4] },
      { maxEdge: 1024, qualities: [0.64, 0.54, 0.46, 0.4] },
      { maxEdge: 860, qualities: [0.45, 0.4, 0.36] },
      { maxEdge: 720, qualities: [0.36, 0.3, 0.25] },
      { maxEdge: 580, qualities: [0.3, 0.24] },
    ];

    let bestResult: CompressedScreenshotResult | null = null;

    for (const pass of passes) {
      const { canvas, width, height } = renderResizedCanvas(
        loaded.source,
        loaded.width,
        loaded.height,
        pass.maxEdge
      );

      for (const quality of pass.qualities) {
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const bytes = estimateDataUrlBytes(dataUrl);
        const candidate: CompressedScreenshotResult = {
          dataUrl,
          bytes,
          width,
          height,
          mimeType,
        };

        if (!bestResult || candidate.bytes < bestResult.bytes) {
          bestResult = candidate;
        }

        if (bytes > 0 && bytes <= maxBytes) {
          return candidate;
        }
      }
    }

    if (bestResult) {
      return bestResult;
    }

    throw new Error('Unable to compress screenshot.');
  } finally {
    loaded.cleanup();
  }
}
