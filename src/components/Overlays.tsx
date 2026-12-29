import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ToastTone } from '../lib/app-context';
import { IconCheck, IconClose, IconImage, IconUpload, IconWarning } from './icons';

// ---------------------------------------------------------------------------
// 右键菜单

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y, originX: 0, originY: 0 });

  // 靠近窗口边缘时向内翻转，保证菜单完整可见
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const flipX = x + width + 8 > window.innerWidth;
    const flipY = y + height + 8 > window.innerHeight;
    setPos({
      left: flipX ? Math.max(8, x - width) : x,
      top: flipY ? Math.max(8, y - height) : y,
      originX: flipX ? 1 : 0,
      originY: flipY ? 1 : 0,
    });
  }, [x, y]);

  useEffect(() => {
    const close = () => onClose();
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('wheel', close);
    };
  }, [onClose]);

  return (
    <motion.div
      ref={ref}
      className="menu context-menu"
      role="menu"
      style={{ left: pos.left, top: pos.top, originX: pos.originX, originY: pos.originY }}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
      transition={{ type: 'spring', stiffness: 600, damping: 36 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          className={`menu-item${item.danger ? ' is-danger' : ''}`}
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.shortcut && <kbd>{item.shortcut}</kbd>}
        </button>
      ))}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// 轻提示

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

export function Toaster({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toaster" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            className={`toast is-${toast.tone}`}
            initial={{ opacity: 0, y: 24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
            onClick={() => onDismiss(toast.id)}
          >
            <span className="toast-icon">
              {toast.tone === 'success' ? (
                <IconCheck size={14} strokeWidth={2.6} />
              ) : toast.tone === 'error' ? (
                <IconClose size={13} strokeWidth={2.6} />
              ) : (
                <IconWarning size={14} strokeWidth={2.2} />
              )}
            </span>
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 把图片拖到窗口上时的提示层

export function DropOverlay({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="drop-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className="drop-overlay-card"
            initial={{ scale: 0.9, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          >
            <span className="drop-overlay-icon">
              <IconUpload size={28} />
            </span>
            <strong>松开鼠标，新建一款游戏</strong>
            <span>第一张图会作为封面，其余的作为截图</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// 空状态

export function EmptyLibrary({ onAdd }: { onAdd: () => void }) {
  return (
    <motion.div
      className="empty"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 24, delay: 0.1 }}
    >
      <div className="empty-art" aria-hidden="true">
        <motion.div
          className="empty-card empty-card-1"
          animate={{ y: [0, -8, 0], rotate: [-10, -8, -10] }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="empty-card empty-card-3"
          animate={{ y: [0, -6, 0], rotate: [10, 12, 10] }}
          transition={{ duration: 5.6, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
        />
        <motion.div
          className="empty-card empty-card-2"
          animate={{ y: [0, -12, 0] }}
          transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
        >
          <IconImage size={30} />
        </motion.div>
      </div>
      <h2>还没有记录任何游戏</h2>
      <p>
        把玩过的游戏都收进来吧：一张封面、一个评分、几句感想。
        <br />
        也可以直接把封面图片拖进窗口，或者按 Ctrl+V 粘贴。
      </p>
      <motion.button
        className="btn btn-primary btn-lg"
        onClick={onAdd}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
      >
        添加第一款游戏
      </motion.button>
    </motion.div>
  );
}

export function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <motion.div className="no-results" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <p>
        没有找到与「<b>{query.trim()}</b>」相关的游戏
      </p>
      <button className="btn btn-ghost" onClick={onClear}>
        清空搜索
      </button>
    </motion.div>
  );
}
