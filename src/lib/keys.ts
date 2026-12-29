import { useEffect, useRef } from 'react';

type Handler = (event: KeyboardEvent) => void;

/**
 * 键盘「图层」：只有最上层（最后打开）的界面能收到按键。
 * 这样灯箱打开时按 Esc 只关灯箱，不会连详情页一起关掉。
 */
const stack: { current: Handler }[] = [];
let listening = false;

function dispatch(event: KeyboardEvent) {
  stack[stack.length - 1]?.current(event);
}

export function useKeyLayer(handler: Handler, active = true) {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!active) return;
    if (!listening) {
      window.addEventListener('keydown', dispatch);
      listening = true;
    }
    const entry = { current: (event: KeyboardEvent) => ref.current(event) };
    stack.push(entry);
    return () => {
      const index = stack.indexOf(entry);
      if (index >= 0) stack.splice(index, 1);
    };
  }, [active]);
}

/** 焦点在输入框里时，不把字母按键当作快捷键 */
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Ctrl（macOS 上是 Cmd）是否按下；键盘、鼠标、滚轮事件都适用 */
export function isMod(event: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return event.ctrlKey || event.metaKey;
}
