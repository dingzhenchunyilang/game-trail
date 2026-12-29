import type { Game, ImageRef, SortKey } from './types';

export const LIBRARY_VERSION = 1;

const HEX = /^#[0-9a-f]{6}$/i;

function normalizeImage(raw: unknown): ImageRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.file !== 'string' || !r.file) return null;
  return {
    file: r.file,
    thumb: typeof r.thumb === 'string' && r.thumb ? r.thumb : r.file,
    width: Number(r.width) > 0 ? Number(r.width) : 1,
    height: Number(r.height) > 0 ? Number(r.height) : 1,
    color: typeof r.color === 'string' && HEX.test(r.color) ? r.color : '#6b6b80',
  };
}

/** 尽量宽容地读取每条记录：缺字段就补默认值，绝不因为个别字段丢掉整条数据 */
function normalizeGame(raw: unknown, index: number): Game | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const now = Date.now();
  const createdAt = Number(r.createdAt) || now - index;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    name: typeof r.name === 'string' ? r.name : '',
    rating: Math.max(0, Math.min(10, Math.round(Number(r.rating) || 0))),
    review: typeof r.review === 'string' ? r.review : '',
    cover: normalizeImage(r.cover),
    screenshots: Array.isArray(r.screenshots)
      ? r.screenshots.map(normalizeImage).filter((x): x is ImageRef => x !== null)
      : [],
    createdAt,
    updatedAt: Number(r.updatedAt) || createdAt,
  };
}

export function parseLibrary(text: string): Game[] {
  const raw: unknown = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { games?: unknown }).games)) {
    throw new Error('资料库文件的格式不正确');
  }
  return (raw as { games: unknown[] }).games.map(normalizeGame).filter((g): g is Game => g !== null);
}

export function serializeLibrary(games: Game[]): string {
  return JSON.stringify({ version: LIBRARY_VERSION, games }, null, 2);
}

/** 不依赖安全上下文的随机 id */
export function uid(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 一条记录用到的全部图片文件 */
export function imageFiles(images: (ImageRef | null)[]): string[] {
  const names = new Set<string>();
  for (const img of images) {
    if (!img) continue;
    names.add(img.file);
    names.add(img.thumb);
  }
  return [...names];
}

export function gameImageFiles(game: Game): string[] {
  return imageFiles([game.cover, ...game.screenshots]);
}

const collator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', { numeric: true, sensitivity: 'base' });

export function sortGames(games: Game[], key: SortKey): Game[] {
  const list = [...games];
  switch (key) {
    case 'rating':
      return list.sort((a, b) => b.rating - a.rating || collator.compare(a.name, b.name));
    case 'name':
      return list.sort((a, b) => collator.compare(a.name, b.name));
    case 'recent':
    default:
      return list.sort((a, b) => b.createdAt - a.createdAt);
  }
}

export function filterGames(games: Game[], query: string): Game[] {
  const q = query.trim().toLowerCase();
  if (!q) return games;
  const terms = q.split(/\s+/);
  return games.filter((g) => {
    const hay = `${g.name}\n${g.review}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
