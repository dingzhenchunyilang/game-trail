import { useEffect, useState, type MouseEvent } from 'react';
import { isTauri } from '../lib/backend';
import { LogoMark } from './icons';

type WindowApi = typeof import('@tauri-apps/api/window');

let windowApi: Promise<WindowApi> | null = null;
const loadWindowApi = () => (windowApi ??= import('@tauri-apps/api/window'));

async function currentWindow() {
  const { getCurrentWindow } = await loadWindowApi();
  return getCurrentWindow();
}

interface TitleBarProps {
  /** 关闭前调用，用来等待未完成的保存 */
  beforeClose: () => Promise<void>;
  preview: boolean;
}

/** 自定义标题栏：拖动移动窗口、双击最大化，右侧是 Windows 风格的窗口按钮 */
export function TitleBar({ beforeClose, preview }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | undefined;
    let alive = true;
    void (async () => {
      const win = await currentWindow();
      const sync = async () => alive && setMaximized(await win.isMaximized());
      await sync();
      const stop = await win.onResized(() => void sync());
      if (alive) unlisten = stop;
      else stop();
    })();
    return () => {
      alive = false;
      unlisten?.();
    };
  }, []);

  const onDragStart = (event: MouseEvent) => {
    if (!isTauri || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    void currentWindow().then((win) => (event.detail === 2 ? win.toggleMaximize() : win.startDragging()));
  };

  const minimize = () => void currentWindow().then((win) => win.minimize());
  const toggleMaximize = () => void currentWindow().then((win) => win.toggleMaximize());
  const close = async () => {
    await beforeClose().catch(() => undefined);
    const win = await currentWindow();
    await win.close();
  };

  return (
    <header className="titlebar" onMouseDown={onDragStart}>
      <div className="titlebar-brand">
        <LogoMark size={18} />
        <span className="titlebar-name">游迹</span>
        {preview && <span className="titlebar-badge">浏览器预览 · 数据不会保存</span>}
      </div>
      {isTauri && (
        <div className="window-controls">
          <button className="window-btn" onClick={minimize} aria-label="最小化" title="最小化">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M0 5h10" stroke="currentColor" strokeWidth="1" />
            </svg>
          </button>
          <button
            className="window-btn"
            onClick={toggleMaximize}
            aria-label={maximized ? '向下还原' : '最大化'}
            title={maximized ? '向下还原' : '最大化'}
          >
            {maximized ? (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2.5 2.5V.5h7v7h-2M.5 2.5h7v7h-7z" fill="none" stroke="currentColor" strokeWidth="1" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1" />
              </svg>
            )}
          </button>
          <button className="window-btn window-btn-close" onClick={() => void close()} aria-label="关闭" title="关闭">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" strokeWidth="1.1" />
            </svg>
          </button>
        </div>
      )}
    </header>
  );
}
