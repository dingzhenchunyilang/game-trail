import { stagger, useAnimate } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { ratingLabel, ratingStars } from '../lib/format';
import { StarShape } from './icons';

/** 单颗星：底层暗星 + 按比例裁切的亮星，支持半颗 */
function Star({ fill, size }: { fill: number; size: number }) {
  return (
    <span className={`star${fill > 0 ? ' is-on' : ''}`} style={{ width: size, height: size }}>
      <StarShape size={size} className="star-base" />
      <span className="star-fill" style={{ width: `${fill * 100}%` }}>
        <StarShape size={size} />
      </span>
    </span>
  );
}

function starFill(value: number, index: number) {
  return Math.max(0, Math.min(1, (value - index * 2) / 2));
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={value ? `${ratingStars(value)} 星` : '未评分'}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={starFill(value, i)} size={size} />
      ))}
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (value: number) => void;
  size?: number;
}

/** 可交互的评分：鼠标悬停预览，点击设定，再点一次同样的分数清零；支持方向键 */
export function StarInput({ value, onChange, size = 30 }: StarInputProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const mounted = useRef(false);
  const shown = hover ?? value;

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (value > 0 && scope.current) {
      void animate('.star.is-on', { scale: [1, 1.28, 1] }, { duration: 0.36, delay: stagger(0.035) });
    }
  }, [value, animate, scope]);

  const valueAt = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    return Math.max(1, Math.min(10, Math.ceil(ratio * 10)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    if (event.key in step) {
      event.preventDefault();
      onChange(Math.max(0, Math.min(10, value + step[event.key])));
    } else if (event.key === 'Home' || event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onChange(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      onChange(10);
    }
  };

  return (
    <div className="star-input">
      <div
        ref={scope}
        className="stars stars-interactive"
        role="slider"
        tabIndex={0}
        aria-label="评分"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value}
        aria-valuetext={value ? `${ratingStars(value)} 星，${ratingLabel(value)}` : '未评分'}
        onPointerMove={(e) => setHover(valueAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const next = valueAt(e);
          onChange(next === value ? 0 : next);
        }}
        onKeyDown={onKeyDown}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} fill={starFill(shown, i)} size={size} />
        ))}
      </div>
      <span className={`star-input-label${shown ? '' : ' is-empty'}`}>
        {shown ? (
          <>
            <b>{ratingStars(shown)}</b>
            {ratingLabel(shown)}
          </>
        ) : (
          '点击星星打分'
        )}
      </span>
    </div>
  );
}
