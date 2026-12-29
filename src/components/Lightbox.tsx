import { AnimatePresence, motion, useIsPresent, type TargetAndTransition } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context';
import { useKeyLayer } from '../lib/keys';
import type { ImageRef } from '../lib/types';
import { LazyImage } from './CoverArt';
import { IconChevronLeft, IconChevronRight, IconClose } from './icons';

interface LightboxProps {
  items: ImageRef[];
  index: number;
  onIndex: (index: number) => void;
  /** 当前图片在页面上对应缩略图的位置，用来做放大/缩回动画 */
  sourceRect: (index: number) => DOMRect | null;
  onClosed: () => void;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const PAD_X = 96;
const PAD_Y = 72;

function fit(image: ImageRef, area: { width: number; height: number }): Box {
  const maxW = Math.max(120, area.width - PAD_X * 2);
  const maxH = Math.max(120, area.height - PAD_Y * 2);
  const scale = Math.min(maxW / image.width, maxH / image.height, 2);
  const width = image.width * scale;
  const height = image.height * scale;
  return { left: (area.width - width) / 2, top: (area.height - height) / 2, width, height };
}

/** 从缩略图位置飞到目标位置所需的 transform；比例差太多（比如裁切过的封面）就不做 */
function flipFrom(rect: DOMRect | null, box: Box, origin: DOMRect | null): TargetAndTransition | null {
  if (!rect || !origin || rect.width === 0) return null;
  const sourceAspect = rect.width / rect.height;
  const boxAspect = box.width / box.height;
  if (Math.abs(sourceAspect / boxAspect - 1) > 0.04) return null;
  return {
    x: rect.left + rect.width / 2 - (origin.left + box.left + box.width / 2),
    y: rect.top + rect.height / 2 - (origin.top + box.top + box.height / 2),
    scale: rect.width / box.width,
    opacity: 1,
  };
}

const zoomSpring = { type: 'spring', stiffness: 340, damping: 34, mass: 0.9 } as const;

export function Lightbox({ items, index, onIndex, sourceRect, onClosed }: LightboxProps) {
  const { backend } = useApp();
  const rootRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<{ width: number; height: number; rect: DOMRect } | null>(null);
  const [closing, setClosing] = useState<TargetAndTransition | false>(false);
  const [direction, setDirection] = useState(0);
  const openedIndex = useRef(index);
  const lastWheel = useRef(0);
  const isPresent = useIsPresent();

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setArea({ width: el.clientWidth, height: el.clientHeight, rect: el.getBoundingClientRect() });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 预加载前后两张原图，切换时不必等待
  useEffect(() => {
    for (const i of [index - 1, index + 1]) {
      const item = items[i];
      if (item) new Image().src = backend.imageUrl(item.file);
    }
  }, [index, items, backend]);

  const go = (step: number) => {
    const next = index + step;
    if (closing || next < 0 || next >= items.length) return;
    setDirection(step);
    onIndex(next);
  };

  const close = () => {
    if (closing || !area) return;
    const box = fit(items[index], area);
    const back = flipFrom(sourceRect(index), box, area.rect);
    setClosing(back ?? { opacity: 0, scale: 0.94 });
  };

  useKeyLayer((event) => {
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowLeft') go(-1);
    else if (event.key === 'ArrowRight') go(1);
    else return;
    event.preventDefault();
  }, isPresent);

  const item = items[index];
  const box = area ? fit(item, area) : null;
  const isFirst = index === openedIndex.current && direction === 0;
  const opening = isFirst && box && area ? flipFrom(sourceRect(index), box, area.rect) : null;

  return (
    <div
      ref={rootRef}
      className="lightbox"
      onClick={close}
      onWheel={(event) => {
        // 滚轮翻页：每次滚动只翻一张
        const now = performance.now();
        if (Math.abs(event.deltaY) < 20 || now - lastWheel.current < 320) return;
        lastWheel.current = now;
        go(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {/* 背景单独做淡入淡出：图片飞回缩略图的过程中要保持完全不透明 */}
      <motion.div
        className="lightbox-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: closing ? 0 : 1 }}
        transition={{ duration: closing ? 0.3 : 0.24 }}
      />
      {box && (
        <AnimatePresence initial custom={direction}>
          <motion.div
            key={index}
            className="lightbox-frame"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height, backgroundColor: item.color }}
            custom={direction}
            variants={{
              exit: (dir: number) => ({
                x: dir * -90,
                opacity: 0,
                scale: 0.96,
                transition: { duration: 0.22, ease: [0.4, 0, 1, 1] },
              }),
            }}
            initial={
              opening ?? (isFirst ? { opacity: 0, scale: 0.94 } : { x: direction * 90, opacity: 0, scale: 0.96 })
            }
            animate={closing || { x: 0, y: 0, scale: 1, opacity: 1 }}
            exit="exit"
            transition={zoomSpring}
            onAnimationComplete={() => {
              if (closing) onClosed();
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <LazyImage src={backend.imageUrl(item.thumb)} fade={false} eager />
            {item.file !== item.thumb && <LazyImage src={backend.imageUrl(item.file)} eager />}
          </motion.div>
        </AnimatePresence>
      )}

      <motion.div
        className="lightbox-chrome"
        initial={{ opacity: 0 }}
        animate={{ opacity: closing ? 0 : 1 }}
        transition={{ duration: 0.2, delay: closing ? 0 : 0.12 }}
      >
        <button
          className="icon-btn lightbox-close"
          onClick={(e) => {
            e.stopPropagation();
            close();
          }}
          aria-label="关闭（Esc）"
          title="关闭（Esc）"
        >
          <IconClose size={18} />
        </button>
        {items.length > 1 && (
          <>
            <button
              className="icon-btn lightbox-nav lightbox-prev"
              disabled={index === 0}
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              aria-label="上一张"
            >
              <IconChevronLeft size={22} />
            </button>
            <button
              className="icon-btn lightbox-nav lightbox-next"
              disabled={index === items.length - 1}
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              aria-label="下一张"
            >
              <IconChevronRight size={22} />
            </button>
            <div className="lightbox-counter">
              {index + 1} <span>/ {items.length}</span>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
