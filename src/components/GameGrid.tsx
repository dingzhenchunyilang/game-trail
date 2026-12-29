import { AnimatePresence, motion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import { cssVars } from '../lib/format';
import type { Density, Game } from '../lib/types';
import { GameCard } from './GameCard';

export const CARD_MIN_WIDTH: Record<Density, number> = { compact: 148, cozy: 188, large: 244 };

interface GameGridProps {
  games: Game[];
  density: Density;
  /** 正在打开或刚关闭的那张卡片，提高层级让封面飞行时不被遮住 */
  liftedId: string | null;
  /** 刚添加的卡片：闪一下提示位置 */
  highlightId: string | null;
  onOpen: (id: string) => void;
  onMenu: (id: string, x: number, y: number) => void;
}

const layoutSpring = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;

/** memo：父组件里滚动、拖拽等状态变化时，不让整面封面墙重新渲染和测量布局 */
export const GameGrid = memo(function GameGrid({
  games,
  density,
  liftedId,
  highlightId,
  onOpen,
  onMenu,
}: GameGridProps) {
  // 只有首次出现时逐个错落入场；之后的增删用普通动画
  const firstPaint = useRef(true);
  useEffect(() => {
    const id = window.setTimeout(() => (firstPaint.current = false), 1200);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="grid" style={cssVars({ '--card-min': `${CARD_MIN_WIDTH[density]}px` })}>
      <AnimatePresence mode="popLayout">
        {games.map((game, index) => {
          const delay = firstPaint.current ? Math.min(index, 24) * 0.035 : 0;
          return (
            <motion.div
              key={game.id}
              className={`grid-cell${liftedId === game.id ? ' is-lifted' : ''}${highlightId === game.id ? ' is-new' : ''}`}
              data-game-id={game.id}
              layout="position"
              initial={{ opacity: 0, y: 28, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.86, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
              transition={{
                layout: layoutSpring,
                opacity: { duration: 0.4, delay },
                y: { type: 'spring', stiffness: 260, damping: 26, delay },
                scale: { type: 'spring', stiffness: 260, damping: 26, delay },
              }}
            >
              <GameCard game={game} onOpen={onOpen} onMenu={onMenu} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
});
