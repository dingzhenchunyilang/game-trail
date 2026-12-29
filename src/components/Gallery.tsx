import { motion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/app-context';
import type { ImageRef } from '../lib/types';
import { LazyImage } from './CoverArt';
import { IconExpand } from './icons';

interface Row {
  indices: number[];
  height: number;
  /** 最后一行不足一整行时不拉伸 */
  full: boolean;
}

/** 等高行布局：每行图片高度相同、保持原始比例、刚好铺满宽度 */
function justify(images: ImageRef[], width: number, target: number, gap: number): Row[] {
  const rows: Row[] = [];
  let indices: number[] = [];
  let aspectSum = 0;
  images.forEach((image, i) => {
    indices.push(i);
    aspectSum += image.width / image.height;
    if (aspectSum * target + gap * (indices.length - 1) >= width) {
      rows.push({ indices, height: (width - gap * (indices.length - 1)) / aspectSum, full: true });
      indices = [];
      aspectSum = 0;
    }
  });
  if (indices.length) {
    rows.push({
      indices,
      height: Math.min(target, (width - gap * (indices.length - 1)) / aspectSum),
      full: false,
    });
  }
  return rows;
}

interface GalleryProps {
  images: ImageRef[];
  /** 灯箱里的序号偏移（封面占第 0 位时为 1） */
  offset: number;
  /** 灯箱正在展示的序号：对应的缩略图先隐藏，看起来就像图片从这里飞出去 */
  hiddenIndex: number | null;
  onOpen: (index: number) => void;
}

const GAP = 10;

export function Gallery({ images, offset, hiddenIndex, onOpen }: GalleryProps) {
  const { backend } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const target = width > 900 ? 210 : 170;
  const rows = useMemo(() => (width ? justify(images, width, target, GAP) : []), [images, width, target]);

  return (
    <div className="gallery" ref={ref}>
      {rows.map((row, r) => (
        <div className="gallery-row" key={r} style={{ height: row.height, gap: GAP }}>
          {row.indices.map((i) => {
            const image = images[i];
            const aspect = image.width / image.height;
            return (
              <motion.button
                key={image.file}
                className={`gallery-tile${hiddenIndex === i + offset ? ' is-hidden' : ''}`}
                data-lightbox-index={i + offset}
                style={
                  row.full
                    ? { flex: `${aspect} ${aspect} 0`, backgroundColor: image.color }
                    : { width: aspect * row.height, flex: 'none', backgroundColor: image.color }
                }
                onClick={() => onOpen(i + offset)}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 + Math.min(i, 12) * 0.04, type: 'spring', stiffness: 260, damping: 28 }}
                aria-label={`查看第 ${i + 1} 张截图`}
              >
                <LazyImage src={backend.imageUrl(image.thumb)} />
                <span className="gallery-tile-hint" aria-hidden="true">
                  <IconExpand size={15} />
                </span>
              </motion.button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
