import { motion, useIsPresent } from 'motion/react';
import { useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/app-context';
import { cssVars, formatDate, ratingLabel, ratingStars } from '../lib/format';
import { isMod, isTyping, useKeyLayer } from '../lib/keys';
import type { Game } from '../lib/types';
import { CoverArt } from './CoverArt';
import { accentOf, coverFlight } from './GameCard';
import { Gallery } from './Gallery';
import { IconBack, IconEdit, IconExpand, IconImage, IconTrash } from './icons';
import { Lightbox } from './Lightbox';
import { Stars } from './Stars';

interface GameDetailProps {
  game: Game;
  onClose: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

const enter = { type: 'spring', stiffness: 260, damping: 28 } as const;

export function GameDetail({ game, onClose, onEdit, onDelete }: GameDetailProps) {
  const { backend } = useApp();
  const isPresent = useIsPresent();
  const rootRef = useRef<HTMLDivElement>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [hidden, setHidden] = useState<number | null>(null);
  const accent = accentOf(game);

  // 灯箱的图片序列：封面在最前，后面是截图
  const items = useMemo(() => (game.cover ? [game.cover, ...game.screenshots] : game.screenshots), [game]);
  const offset = game.cover ? 1 : 0;

  const openLightbox = (index: number) => {
    setLightbox(index);
    setHidden(index);
  };

  const sourceRect = (index: number) =>
    rootRef.current?.querySelector(`[data-lightbox-index="${index}"]`)?.getBoundingClientRect() ?? null;

  useKeyLayer((event) => {
    if (isTyping(event)) return;
    const key = event.key.toLowerCase();
    if (event.key === 'Escape' || event.key === 'Backspace') onClose();
    else if (key === 'e' || (isMod(event) && key === 'e')) onEdit(game.id);
    else if (event.key === 'Delete') onDelete(game.id);
    else return;
    event.preventDefault();
  }, isPresent);

  return (
    <div className="detail" ref={rootRef} style={cssVars({ '--accent': accent })}>
      <motion.div
        className="detail-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      >
        {game.cover && <img className="detail-backdrop-img" src={backend.imageUrl(game.cover.thumb)} alt="" />}
        <div className="detail-backdrop-tint" />
      </motion.div>

      <motion.div className="detail-scroll" layoutScroll>
        <motion.div
          className="detail-topbar"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ ...enter, delay: 0.05 }}
        >
          <button className="btn btn-ghost" onClick={onClose} title="返回（Esc）">
            <IconBack size={16} />
            返回
          </button>
          <div className="detail-actions">
            <button className="btn btn-ghost" onClick={() => onEdit(game.id)} title="编辑（E）">
              <IconEdit size={16} />
              编辑
            </button>
            <button className="btn btn-ghost btn-danger" onClick={() => onDelete(game.id)} title="删除（Delete）">
              <IconTrash size={16} />
              删除
            </button>
          </div>
        </motion.div>

        <div className="detail-hero">
          <motion.div
            layoutId={`cover-${game.id}`}
            className={`detail-cover${game.cover ? ' is-zoomable' : ''}${hidden === 0 && game.cover ? ' is-hidden' : ''}`}
            style={{ borderRadius: 20 }}
            data-lightbox-index={game.cover ? 0 : undefined}
            onClick={game.cover ? () => openLightbox(0) : undefined}
            transition={coverFlight}
          >
            <CoverArt cover={game.cover} name={game.name} hires fade={false} />
            {game.cover && (
              <span className="detail-cover-hint" aria-hidden="true">
                <IconExpand size={16} />
              </span>
            )}
          </motion.div>

          <motion.div
            className="detail-info"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8, transition: { duration: 0.14 } }}
            transition={{ ...enter, delay: 0.1 }}
          >
            <h1 className="detail-title">{game.name || '未命名'}</h1>

            <div className="detail-rating">
              <Stars value={game.rating} size={22} />
              {game.rating > 0 ? (
                <>
                  <span className="detail-score">{ratingStars(game.rating)}</span>
                  <span className="detail-label">{ratingLabel(game.rating)}</span>
                </>
              ) : (
                <span className="detail-label is-muted">未评分</span>
              )}
            </div>

            <div className="detail-meta">
              <span>添加于 {formatDate(game.createdAt)}</span>
              {game.updatedAt - game.createdAt > 60_000 && (
                <>
                  <span className="dot" />
                  <span>更新于 {formatDate(game.updatedAt)}</span>
                </>
              )}
              {game.screenshots.length > 0 && (
                <>
                  <span className="dot" />
                  <span>{game.screenshots.length} 张截图</span>
                </>
              )}
            </div>

            {game.review.trim() ? (
              <div className="detail-review">{game.review}</div>
            ) : (
              <button className="detail-review-empty" onClick={() => onEdit(game.id)}>
                <IconEdit size={16} />
                还没有写评价，点这里补上
              </button>
            )}
          </motion.div>
        </div>

        <motion.section
          className="detail-section"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ ...enter, delay: 0.16 }}
        >
          <h2 className="section-title">
            截图
            {game.screenshots.length > 0 && <span className="section-count">{game.screenshots.length}</span>}
          </h2>
          {game.screenshots.length > 0 ? (
            <Gallery images={game.screenshots} offset={offset} hiddenIndex={hidden} onOpen={openLightbox} />
          ) : (
            <button className="gallery-empty" onClick={() => onEdit(game.id)}>
              <IconImage size={22} />
              <span>还没有截图</span>
              <small>编辑这款游戏即可添加</small>
            </button>
          )}
        </motion.section>
      </motion.div>

      {lightbox !== null && (
        <Lightbox
          items={items}
          index={lightbox}
          onIndex={(index) => {
            setLightbox(index);
            setHidden(index);
          }}
          sourceRect={sourceRect}
          onClosed={() => {
            setLightbox(null);
            setHidden(null);
          }}
        />
      )}
    </div>
  );
}
