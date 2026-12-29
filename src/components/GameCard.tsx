import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { memo, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { releaseAmbient, setAmbient } from '../lib/ambient';
import { cssVars, hueFromText } from '../lib/format';
import type { Game } from '../lib/types';
import { CoverArt } from './CoverArt';
import { Stars } from './Stars';

const TILT = 9;
const tiltSpring = { stiffness: 260, damping: 22, mass: 0.6 };
/** 封面在卡片和详情页之间飞行用的弹簧，两个方向保持一致 */
export const coverFlight = { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 } as const;

interface GameCardProps {
  game: Game;
  onOpen: (id: string) => void;
  onMenu: (id: string, x: number, y: number) => void;
}

export function accentOf(game: Game): string {
  return game.cover?.color ?? `hsl(${hueFromText(game.name || '?')} 70% 56%)`;
}

/** 封面卡片：跟随鼠标 3D 倾斜，表面有一道随光标移动的高光 */
export const GameCard = memo(function GameCard({ game, onOpen, onMenu }: GameCardProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const rotateX = useSpring(0, tiltSpring);
  const rotateY = useSpring(0, tiltSpring);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(30);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.24), rgba(255,255,255,0.06) 30%, transparent 62%)`;
  const accent = accentOf(game);

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    rotateY.set((px - 0.5) * TILT * 2);
    rotateX.set((0.5 - py) * TILT * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
  };

  const resetTilt = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  const open = () => {
    // 先把倾斜立即归零，共享元素过渡要从端正的位置起飞
    rotateX.jump(0);
    rotateY.jump(0);
    if (tiltRef.current) tiltRef.current.style.transform = 'none';
    onOpen(game.id);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
    }
  };

  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    onMenu(game.id, event.clientX, event.clientY);
  };

  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      aria-label={game.name || '未命名'}
      style={cssVars({ '--accent': accent })}
      onClick={open}
      onKeyDown={onKeyDown}
      onContextMenu={onContextMenu}
      onMouseEnter={() => setAmbient(accent)}
      onMouseLeave={releaseAmbient}
    >
      <div className="card-frame" ref={frameRef} onPointerMove={onPointerMove} onPointerLeave={resetTilt}>
        <div className="card-glow" aria-hidden="true" />
        <motion.div
          ref={tiltRef}
          className="card-tilt"
          style={{ rotateX, rotateY, transformPerspective: 900 }}
          whileHover={{ y: -6, scale: 1.035 }}
          whileTap={{ scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 380, damping: 26 }}
        >
          {/* 阴影、描边、高光都在这个元素里，打开详情时跟着封面一起飞 */}
          <motion.div
            layoutId={`cover-${game.id}`}
            className="card-cover"
            style={{ borderRadius: 14 }}
            transition={coverFlight}
          >
            <CoverArt cover={game.cover} name={game.name} />
            <motion.div className="card-glare" style={{ background: glare }} aria-hidden="true" />
            <div className="card-edge" aria-hidden="true" />
          </motion.div>
        </motion.div>
      </div>
      <div className="card-meta">
        <div className="card-name" title={game.name}>
          {game.name || '未命名'}
        </div>
        <div className="card-sub">
          <Stars value={game.rating} size={12} />
          {game.screenshots.length > 0 && <span className="card-count">{game.screenshots.length} 张截图</span>}
        </div>
      </div>
    </div>
  );
});
