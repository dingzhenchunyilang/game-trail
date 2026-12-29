import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context';
import { firstGlyph, hueFromText } from '../lib/format';
import type { ImageRef } from '../lib/types';

/** 没有封面时：根据名字生成固定配色的渐变 + 首字 */
export function CoverPlaceholder({ name }: { name: string }) {
  const hue = hueFromText(name || '?');
  return (
    <div
      className="cover-placeholder"
      style={{
        background: `radial-gradient(120% 80% at 20% 10%, hsl(${hue} 55% 42% / 0.85), transparent 60%),
          radial-gradient(90% 70% at 90% 100%, hsl(${(hue + 50) % 360} 60% 46% / 0.55), transparent 65%),
          linear-gradient(160deg, hsl(${hue} 40% 17%), hsl(${(hue + 30) % 360} 45% 9%))`,
      }}
    >
      <span className="cover-placeholder-glyph">{firstGlyph(name)}</span>
      <span className="cover-placeholder-name">{name || '未命名'}</span>
    </div>
  );
}

interface LazyImageProps {
  src: string;
  className?: string;
  /** 加载完成后淡入；共享元素过渡中的图片不要淡入，否则飞行途中会是透明的 */
  fade?: boolean;
  eager?: boolean;
  onLoad?: () => void;
}

export function LazyImage({ src, className = '', fade = true, eager = false, onLoad }: LazyImageProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoaded(true);
      onLoad?.();
    }
    // 只在地址变化时检查（缓存命中的图片可能在挂载前就已加载完）
  }, [src]);

  return (
    <img
      ref={ref}
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      className={`${className}${fade ? ' img-fade' : ''}${loaded ? ' is-loaded' : ''}`}
      onLoad={() => {
        setLoaded(true);
        onLoad?.();
      }}
    />
  );
}

interface CoverArtProps {
  cover: ImageRef | null;
  name: string;
  /** 详情页大图：先显示缩略图，再叠加原图 */
  hires?: boolean;
  fade?: boolean;
}

export function CoverArt({ cover, name, hires = false, fade = true }: CoverArtProps) {
  const { backend } = useApp();
  if (!cover) return <CoverPlaceholder name={name} />;
  return (
    <div className="cover-art" style={{ backgroundColor: cover.color }}>
      <LazyImage src={backend.imageUrl(cover.thumb)} fade={fade} eager={hires} />
      {hires && cover.file !== cover.thumb && <LazyImage src={backend.imageUrl(cover.file)} eager />}
    </div>
  );
}
