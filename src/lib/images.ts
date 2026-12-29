import type { Backend } from './backend';
import { uid } from './library';
import type { ImageRef } from './types';

export type ImageKind = 'cover' | 'screenshot';

/** 原图长边上限：封面不需要太大，截图保留到 4K */
const FULL_MAX: Record<ImageKind, number> = { cover: 1600, screenshot: 3840 };
/** 缩略图长边上限：封面墙和截图列表只加载缩略图 */
const THUMB_MAX = 640;

interface Encoded {
  blob: Blob;
  ext: 'webp' | 'jpg';
}

export interface ProcessedImage {
  full: Encoded;
  thumb: Encoded;
  width: number;
  height: number;
  color: string;
}

export const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif';

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

export function imageFilesFrom(list: FileList | File[] | null | undefined): File[] {
  if (!list) return [];
  return Array.from(list).filter(isImageFile);
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('图片编码失败'))), type, quality);
  });
}

async function encode(bitmap: ImageBitmap, maxSide: number, quality: number): Promise<Encoded> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  try {
    const webp = await canvasToBlob(canvas, 'image/webp', quality);
    if (webp.type === 'image/webp') return { blob: webp, ext: 'webp' };
    // 不支持 WebP 编码的内核会退回 PNG，这种情况改用 JPEG
    return { blob: await canvasToBlob(canvas, 'image/jpeg', quality), ext: 'jpg' };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// 一次拖进很多张大图时，同时解码会占用大量内存；限制为两张并行处理
const MAX_PARALLEL = 2;
let running = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

/** 解码、缩放并压缩一张图片，同时提取主色调 */
export function processImage(source: Blob, kind: ImageKind): Promise<ProcessedImage> {
  return withSlot(() => processNow(source, kind));
}

async function processNow(source: Blob, kind: ImageKind): Promise<ProcessedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new Error('无法读取这张图片');
  }
  try {
    if (!bitmap.width || !bitmap.height) throw new Error('图片尺寸无效');
    const full = await encode(bitmap, FULL_MAX[kind], 0.9);
    const thumb = await encode(bitmap, THUMB_MAX, 0.84);
    return { full, thumb, width: bitmap.width, height: bitmap.height, color: dominantColor(bitmap) };
  } finally {
    bitmap.close();
  }
}

/** 把处理好的图片写入数据目录，返回记录里保存的引用 */
export async function persistImage(backend: Backend, image: ProcessedImage): Promise<ImageRef> {
  const id = uid();
  const file = `${id}.${image.full.ext}`;
  const thumb = `${id}_t.${image.thumb.ext}`;
  await backend.saveImage(file, image.full.blob);
  await backend.saveImage(thumb, image.thumb.blob);
  return { file, thumb, width: image.width, height: image.height, color: image.color };
}

// ---------------------------------------------------------------------------
// 主色调提取：按色相分桶，取「饱和、亮度适中」像素最多的那一桶

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

const BUCKETS = 24;

export function dominantColor(source: CanvasImageSource): string {
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#6b6b80';
  ctx.drawImage(source, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const weight = new Float64Array(BUCKETS);
  const sumR = new Float64Array(BUCKETS);
  const sumG = new Float64Array(BUCKETS);
  const sumB = new Float64Array(BUCKETS);
  let grayL = 0;
  let grayN = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [h, s, l] = rgbToHsl(r, g, b);
    grayL += l;
    grayN += 1;
    if (s < 0.18 || l < 0.1 || l > 0.9) continue;
    const w = s * s * (1 - Math.abs(l - 0.5) * 1.4);
    const bucket = Math.floor(h / (360 / BUCKETS)) % BUCKETS;
    weight[bucket] += w;
    sumR[bucket] += r * w;
    sumG[bucket] += g * w;
    sumB[bucket] += b * w;
  }

  // 相邻色相一起算分，避免颜色正好落在两个桶的边界上
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < BUCKETS; i++) {
    const score = weight[i] + 0.5 * (weight[(i + 1) % BUCKETS] + weight[(i + BUCKETS - 1) % BUCKETS]);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }

  canvas.width = 0;
  canvas.height = 0;

  if (best < 0 || bestScore < 0.5) {
    // 几乎是黑白图：给一个与整体亮度相符的中性色
    const l = grayN ? grayL / grayN : 0.4;
    return hslToHex(240, 0.08, Math.min(0.6, Math.max(0.35, l)));
  }

  const w = weight[best];
  const [h, s, l] = rgbToHsl(sumR[best] / w, sumG[best] / w, sumB[best] / w);
  // 调整到适合做光晕的饱和度和亮度
  return hslToHex(h, Math.min(0.85, Math.max(0.45, s)), Math.min(0.64, Math.max(0.48, l)));
}
