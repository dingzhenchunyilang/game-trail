import type { CSSProperties } from 'react';

const RATING_LABELS = ['未评分', '糟糕', '很差', '较差', '平庸', '一般', '还行', '不错', '推荐', '力荐', '神作'];

export function ratingLabel(rating: number): string {
  return RATING_LABELS[Math.max(0, Math.min(10, Math.round(rating)))];
}

/** 0–10 分换算成「4.5」这样的星数文本 */
export function ratingStars(rating: number): string {
  const stars = rating / 2;
  return Number.isInteger(stars) ? `${stars}.0` : stars.toFixed(1);
}

const dateFormat = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });

export function formatDate(ms: number): string {
  return dateFormat.format(new Date(ms));
}

/** 根据名字算出稳定的色相，用于没有封面时的占位图 */
export function hueFromText(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

export function firstGlyph(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '?';
  return Array.from(trimmed)[0].toUpperCase();
}

/** 把 CSS 自定义属性放进 style 里 */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as unknown as CSSProperties;
}
