/**
 * 背景环境光：鼠标悬停在哪张封面上，窗口背景就泛起那张封面的主色。
 * 直接改 CSS 变量，不触发 React 重新渲染。
 */
export const DEFAULT_AMBIENT = '#7c6cff';

let resetTimer = 0;

export function setAmbient(color: string | null) {
  window.clearTimeout(resetTimer);
  document.documentElement.style.setProperty('--ambient', color ?? DEFAULT_AMBIENT);
}

/** 稍等一下再恢复默认色，鼠标在卡片之间移动时颜色不会来回闪 */
export function releaseAmbient() {
  window.clearTimeout(resetTimer);
  resetTimer = window.setTimeout(() => setAmbient(null), 240);
}
