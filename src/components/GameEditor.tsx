import { AnimatePresence, motion, useAnimate, useIsPresent } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useApp } from '../lib/app-context';
import {
  ACCEPTED_IMAGE_TYPES,
  imageFilesFrom,
  persistImage,
  processImage,
  type ImageKind,
  type ProcessedImage,
} from '../lib/images';
import { gameImageFiles, imageFiles, uid } from '../lib/library';
import { isMod, useKeyLayer } from '../lib/keys';
import { errorMessage } from '../lib/store';
import type { Game, ImageRef } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';
import { IconClose, IconImage, IconPlus, IconUpload } from './icons';
import { StarInput } from './Stars';

interface DraftImage {
  key: string;
  preview: string;
  existing: ImageRef | null;
  processed: ProcessedImage | null;
  status: 'processing' | 'ready' | 'error';
  error?: string;
}

export interface EditorRequest {
  game: Game | null;
  files?: File[];
}

interface GameEditorProps extends EditorRequest {
  onClose: () => void;
  onSaved: (game: Game, created: boolean) => void;
}

const panelSpring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 } as const;

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer.types).includes('Files');
}

export function GameEditor({ game, files, onClose, onSaved }: GameEditorProps) {
  const { backend, store, toast } = useApp();
  const isPresent = useIsPresent();
  const fromExisting = useCallback(
    (image: ImageRef): DraftImage => ({
      key: image.file,
      preview: backend.imageUrl(image.thumb),
      existing: image,
      processed: null,
      status: 'ready',
    }),
    [backend],
  );

  const [name, setName] = useState(game?.name ?? '');
  const [rating, setRating] = useState(game?.rating ?? 0);
  const [review, setReview] = useState(game?.review ?? '');
  const [cover, setCover] = useState<DraftImage | null>(() => (game?.cover ? fromExisting(game.cover) : null));
  const [shots, setShots] = useState<DraftImage[]>(() => game?.screenshots.map(fromExisting) ?? []);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dropTarget, setDropTarget] = useState<'cover' | 'shots' | null>(null);
  const [nameScope, animateName] = useAnimate<HTMLLabelElement>();
  const coverInput = useRef<HTMLInputElement>(null);
  const shotsInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  // 记录所有创建过的 object URL，关闭时统一释放
  const created = useRef<Set<string>>(new Set());
  useEffect(() => {
    const urls = created.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const patch = useCallback((key: string, next: Partial<DraftImage>) => {
    setCover((c) => (c && c.key === key ? { ...c, ...next } : c));
    setShots((list) => list.map((s) => (s.key === key ? { ...s, ...next } : s)));
  }, []);

  const makeDraft = useCallback(
    (file: File, kind: ImageKind): DraftImage => {
      const preview = URL.createObjectURL(file);
      created.current.add(preview);
      const draft: DraftImage = {
        key: uid(),
        preview,
        existing: null,
        processed: null,
        status: 'processing',
      };
      processImage(file, kind).then(
        (processed) => {
          // 处理完成后预览改用缩略图，释放原图占用的内存
          const thumb = URL.createObjectURL(processed.thumb.blob);
          created.current.add(thumb);
          URL.revokeObjectURL(preview);
          created.current.delete(preview);
          patch(draft.key, { processed, status: 'ready', preview: thumb });
        },
        (error) => patch(draft.key, { status: 'error', error: errorMessage(error) }),
      );
      return draft;
    },
    [patch],
  );

  // 用 ref 同步读取当前封面：连续两次添加时，第二次也能看到第一次设置的封面
  const coverRef = useRef(cover);
  coverRef.current = cover;

  const addFiles = useCallback(
    (list: File[], target: 'cover' | 'shots' | 'auto') => {
      const images = imageFilesFrom(list);
      if (images.length === 0) {
        if (list.length > 0) toast('只能添加图片文件', 'error');
        return;
      }
      setDirty(true);
      let rest = images;
      if (target === 'cover' || (target === 'auto' && !coverRef.current)) {
        const [first, ...others] = images;
        const draft = makeDraft(first, 'cover');
        coverRef.current = draft;
        setCover(draft);
        rest = others;
      }
      if (rest.length) {
        const drafts = rest.map((file) => makeDraft(file, 'screenshot'));
        setShots((current) => [...current, ...drafts]);
      }
    },
    [makeDraft, toast],
  );

  // 从外部（拖到窗口上、粘贴）带进来的图片。放到下一轮事件循环里处理，
  // 这样开发模式下 StrictMode 的「挂载-卸载-再挂载」不会让图片被加两次
  const pendingFiles = useRef(files);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const list = pendingFiles.current;
      pendingFiles.current = undefined;
      if (list?.length) addFiles(list, 'auto');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [addFiles]);

  // 编辑器打开时，Ctrl+V 粘贴图片
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = imageFilesFrom(event.clipboardData?.files);
      if (pasted.length === 0) return;
      event.preventDefault();
      addFiles(pasted, 'auto');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const processing = cover?.status === 'processing' || shots.some((s) => s.status === 'processing');
  const failed = cover?.status === 'error' || shots.some((s) => s.status === 'error');

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const shake = () => {
    void animateName(nameScope.current, { x: [0, -10, 9, -6, 4, 0] }, { duration: 0.42 });
    nameInput.current?.focus();
  };

  const save = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      shake();
      toast('请先填写游戏名称', 'error');
      return;
    }
    if (processing) {
      toast('图片还在处理中，请稍等', 'info');
      return;
    }
    if (failed) {
      toast('有图片处理失败，请先移除它们', 'error');
      return;
    }

    setSaving(true);
    const written: ImageRef[] = [];
    const materialize = async (draft: DraftImage): Promise<ImageRef> => {
      if (draft.existing) return draft.existing;
      const ref = await persistImage(backend, draft.processed!);
      written.push(ref);
      return ref;
    };

    try {
      const nextCover = cover ? await materialize(cover) : null;
      const nextShots: ImageRef[] = [];
      for (const shot of shots) nextShots.push(await materialize(shot));

      const now = Date.now();
      const next: Game = {
        id: game?.id ?? uid(),
        name: trimmed,
        rating,
        review: review.trim(),
        cover: nextCover,
        screenshots: nextShots,
        createdAt: game?.createdAt ?? now,
        updatedAt: now,
      };

      if (game) await store.update(next);
      else await store.add(next);

      // 保存成功后，清理被替换或移除的旧图片
      if (game) {
        const keep = new Set(gameImageFiles(next));
        const stale = gameImageFiles(game).filter((file) => !keep.has(file));
        void backend.deleteImages(stale).catch(() => undefined);
      }
      onSaved(next, !game);
    } catch (error) {
      // 资料库没保存成功：删掉这次新写入的图片，避免留下孤立文件
      void backend.deleteImages(imageFiles(written)).catch(() => undefined);
      toast(`保存失败：${errorMessage(error)}`, 'error');
      setSaving(false);
    }
  };

  useKeyLayer((event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      requestClose();
    } else if (isMod(event) && (event.key === 'Enter' || event.key.toLowerCase() === 's')) {
      event.preventDefault();
      void save();
    }
  }, isPresent && !confirmDiscard);

  const dropHandlers = (target: 'cover' | 'shots') => ({
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDropTarget(target);
    },
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      if (dropTarget !== target) setDropTarget(target);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(null);
      addFiles(Array.from(e.dataTransfer.files), target);
    },
  });

  const removeShot = (key: string) => {
    setDirty(true);
    setShots((list) => list.filter((s) => s.key !== key));
  };

  return (
    <div
      className="modal-layer"
      onDragOver={(e) => {
        if (hasFiles(e)) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropTarget(null);
        addFiles(Array.from(e.dataTransfer.files), 'auto');
      }}
    >
      <motion.div
        className="modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={requestClose}
      />
      <motion.form
        className="modal editor"
        onSubmit={save}
        initial={{ opacity: 0, y: 32, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
        transition={panelSpring}
      >
        <header className="modal-header">
          <h2>{game ? '编辑游戏' : '添加游戏'}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="关闭">
            <IconClose size={18} />
          </button>
        </header>

        <div className="modal-body">
          <div className="editor-top">
            <div
              className={`cover-drop${cover ? ' has-image' : ''}${dropTarget === 'cover' ? ' is-over' : ''}`}
              {...dropHandlers('cover')}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {cover ? (
                  <motion.div
                    key={cover.key}
                    className="cover-drop-image"
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.32 }}
                  >
                    <img src={cover.preview} alt="" draggable={false} />
                    <ImageStatus draft={cover} />
                    <div className="cover-drop-actions">
                      <button type="button" className="chip" onClick={() => coverInput.current?.click()}>
                        更换
                      </button>
                      <button
                        type="button"
                        className="chip chip-danger"
                        onClick={() => {
                          setDirty(true);
                          setCover(null);
                        }}
                      >
                        移除
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.button
                    key="empty"
                    type="button"
                    className="cover-drop-empty"
                    onClick={() => coverInput.current?.click()}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <span className="cover-drop-icon">
                      <IconUpload size={22} />
                    </span>
                    <span className="cover-drop-title">添加封面</span>
                    <span className="cover-drop-hint">
                      拖入图片、点击选择
                      <br />或 Ctrl+V 粘贴
                    </span>
                  </motion.button>
                )}
              </AnimatePresence>
              <input
                ref={coverInput}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
                hidden
                onChange={(e) => {
                  addFiles(Array.from(e.target.files ?? []), 'cover');
                  e.target.value = '';
                }}
              />
            </div>

            <div className="editor-fields">
              <label className="field" ref={nameScope}>
                <span className="field-label">名称</span>
                <input
                  ref={nameInput}
                  className="input input-lg"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="例如：艾尔登法环"
                  maxLength={120}
                  autoFocus
                  spellCheck={false}
                />
              </label>

              <div className="field">
                <span className="field-label">评分</span>
                <StarInput
                  value={rating}
                  onChange={(value) => {
                    setRating(value);
                    setDirty(true);
                  }}
                />
              </div>

              <label className="field field-grow">
                <span className="field-label">
                  评价
                  {review.length > 0 && <span className="field-count">{review.length} 字</span>}
                </span>
                <textarea
                  className="input textarea"
                  value={review}
                  onChange={(e) => {
                    setReview(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="玩下来感觉怎么样？印象最深的瞬间、喜欢或不喜欢的地方……"
                />
              </label>
            </div>
          </div>

          <div className={`editor-shots${dropTarget === 'shots' ? ' is-over' : ''}`} {...dropHandlers('shots')}>
            <div className="field-label">
              截图
              {shots.length > 0 && <span className="field-count">{shots.length} 张</span>}
              <span className="field-hint">可以一次拖入多张</span>
            </div>
            <div className="shot-grid">
              <motion.button
                type="button"
                className="shot-add"
                onClick={() => shotsInput.current?.click()}
                whileTap={{ scale: 0.97 }}
              >
                <IconPlus size={20} />
                <span>添加截图</span>
              </motion.button>
              <AnimatePresence mode="popLayout" initial={false}>
                {shots.map((shot) => (
                  <motion.div
                    key={shot.key}
                    className="shot-tile"
                    layout
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.16 } }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  >
                    <img src={shot.preview} alt="" draggable={false} />
                    <ImageStatus draft={shot} />
                    <button
                      type="button"
                      className="shot-remove"
                      onClick={() => removeShot(shot.key)}
                      aria-label="移除这张截图"
                    >
                      <IconClose size={12} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            <input
              ref={shotsInput}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES}
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []), 'shots');
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <footer className="modal-footer">
          <span className="modal-hint">
            <kbd>Ctrl</kbd> + <kbd>Enter</kbd> 保存
          </span>
          <button type="button" className="btn btn-ghost" onClick={requestClose} disabled={saving}>
            取消
          </button>
          <motion.button type="submit" className="btn btn-primary" disabled={saving} whileTap={{ scale: 0.97 }}>
            {saving ? <span className="spinner" /> : null}
            {saving ? '保存中' : processing ? '处理图片中…' : '保存'}
          </motion.button>
        </footer>
      </motion.form>

      <AnimatePresence>
        {confirmDiscard && (
          <ConfirmDialog
            title="放弃未保存的修改？"
            message="关闭后，这次填写的内容和添加的图片都不会保留。"
            confirmText="放弃修改"
            cancelText="继续编辑"
            tone="danger"
            onConfirm={() => {
              setConfirmDiscard(false);
              onClose();
            }}
            onCancel={() => setConfirmDiscard(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ImageStatus({ draft }: { draft: DraftImage }) {
  return (
    <AnimatePresence>
      {draft.status === 'processing' && (
        <motion.div
          className="image-status is-processing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <span className="spinner" />
        </motion.div>
      )}
      {draft.status === 'error' && (
        <motion.div className="image-status is-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <IconImage size={18} />
          <span>{draft.error ?? '处理失败'}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
