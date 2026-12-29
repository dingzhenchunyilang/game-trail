import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GameDetail } from './components/GameDetail';
import { GameEditor, type EditorRequest } from './components/GameEditor';
import { accentOf } from './components/GameCard';
import { GameGrid } from './components/GameGrid';
import { IconEdit, IconExpand, IconFolder, IconTrash, IconWarning, LogoMark } from './components/icons';
import {
  ContextMenu,
  DropOverlay,
  EmptyLibrary,
  NoResults,
  Toaster,
  type MenuItem,
  type Toast,
} from './components/Overlays';
import { TitleBar } from './components/TitleBar';
import { Toolbar } from './components/Toolbar';
import { releaseAmbient, setAmbient } from './lib/ambient';
import { AppContext, useApp, type AppServices, type ToastTone } from './lib/app-context';
import { createBackend, isTauri, type Backend } from './lib/backend';
import { imageFilesFrom } from './lib/images';
import { filterGames, sortGames } from './lib/library';
import { isMod, isTyping, useKeyLayer } from './lib/keys';
import { createLibraryStore, errorMessage, useLibrary, type LibraryStore } from './lib/store';
import type { Density, Game, SortKey } from './lib/types';

const DENSITY_ORDER: Density[] = ['compact', 'cozy', 'large'];

function usePersistentState<T extends string>(key: string, fallback: T, allowed: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    const stored = localStorage.getItem(key) as T | null;
    return stored && allowed.includes(stored) ? stored : fallback;
  });
  useEffect(() => localStorage.setItem(key, value), [key, value]);
  return [value, setValue] as const;
}

export default function App() {
  const [services, setServices] = useState<{ backend: Backend; store: LibraryStore } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = ++toastId.current;
      setToasts((list) => [...list.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 4200 : 2600);
    },
    [dismiss],
  );

  useEffect(() => {
    let alive = true;
    createBackend().then(
      (backend) => {
        if (!alive) return;
        const store = createLibraryStore(backend);
        setServices({ backend, store });
        void store.load();
      },
      (error) => toast(`初始化失败：${errorMessage(error)}`, 'error'),
    );
    return () => {
      alive = false;
    };
  }, [toast]);

  const context = useMemo<AppServices | null>(() => (services ? { ...services, toast } : null), [services, toast]);

  useBrowserChrome();

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <div className="ambient" aria-hidden="true" />
        <div className="grain" aria-hidden="true" />
        <TitleBar
          beforeClose={() => services?.store.flush() ?? Promise.resolve()}
          preview={services?.backend.kind === 'web'}
        />
        <main className="content">
          {context ? (
            <AppContext.Provider value={context}>
              <Library />
            </AppContext.Provider>
          ) : (
            <Splash />
          )}
        </main>
        <Toaster toasts={toasts} onDismiss={dismiss} />
      </div>
    </MotionConfig>
  );
}

/** 屏蔽 WebView 自带的右键菜单和刷新、打印等浏览器快捷键，让它更像原生应用 */
function useBrowserChrome() {
  useEffect(() => {
    if (!isTauri || import.meta.env.DEV) return;
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('input, textarea, .detail-review')) event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const blocked =
        event.key === 'F5' ||
        event.key === 'F7' ||
        event.key === 'F3' ||
        (isMod(event) && ['r', 'p', 'u', 'g', 'j', '+', '-', '=', '0'].includes(key)) ||
        (isMod(event) && event.shiftKey && ['i', 'c'].includes(key));
      if (blocked) event.preventDefault();
    };
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}

function Splash() {
  return (
    <div className="splash">
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <LogoMark size={56} />
      </motion.div>
    </div>
  );
}

function Library() {
  const { backend, store, toast } = useApp();
  const { status, games, error } = useLibrary(store);

  const [query, setQuery] = useState('');
  const [sort, setSort] = usePersistentState<SortKey>('gt.sort', 'recent', ['recent', 'rating', 'name']);
  const [density, setDensity] = usePersistentState<Density>('gt.density', 'cozy', DENSITY_ORDER);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [liftedId, setLiftedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const [deleting, setDeleting] = useState<Game | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const editorOpen = useRef(false);
  editorOpen.current = editor !== null;
  const overlayOpen = useRef(false);
  overlayOpen.current = editor !== null || selectedId !== null || deleting !== null;

  const visible = useMemo(() => sortGames(filterGames(games, query), sort), [games, query, sort]);
  const selected = useMemo(() => games.find((g) => g.id === selectedId) ?? null, [games, selectedId]);
  const average = useMemo(() => {
    const rated = games.filter((g) => g.rating > 0);
    return rated.length ? rated.reduce((sum, g) => sum + g.rating, 0) / rated.length / 2 : null;
  }, [games]);

  const openGame = useCallback((id: string) => {
    setMenu(null);
    setLiftedId(null);
    setSelectedId(id);
  }, []);

  const closeGame = useCallback(() => {
    setSelectedId((id) => {
      if (id) {
        // 封面飞回卡片的这段时间里，把卡片提到最上层
        setLiftedId(id);
        window.setTimeout(() => setLiftedId((current) => (current === id ? null : current)), 700);
      }
      return null;
    });
    releaseAmbient();
  }, []);

  useEffect(() => {
    if (selected) setAmbient(accentOf(selected));
  }, [selected]);

  const openMenu = useCallback((id: string, x: number, y: number) => setMenu({ id, x, y }), []);

  const openEditor = useCallback((request: EditorRequest) => {
    setMenu(null);
    setEditor(request);
  }, []);

  const requestDelete = useCallback(
    (id: string) => {
      setMenu(null);
      const game = games.find((g) => g.id === id);
      if (game) setDeleting(game);
    },
    [games],
  );

  const confirmDelete = async () => {
    const game = deleting;
    setDeleting(null);
    if (!game) return;
    if (selectedId === game.id) setSelectedId(null);
    try {
      await store.remove(game.id);
      toast(`已删除《${game.name || '未命名'}》`);
    } catch (e) {
      toast(`删除失败：${errorMessage(e)}`, 'error');
    }
  };

  const onSaved = (game: Game, created: boolean) => {
    setEditor(null);
    toast(created ? `已添加《${game.name}》` : '修改已保存');
    if (created) {
      setQuery('');
      setHighlightId(game.id);
      window.setTimeout(() => setHighlightId((id) => (id === game.id ? null : id)), 1800);
      // 等卡片渲染出来再滚动到它
      window.setTimeout(() => {
        scrollRef.current
          ?.querySelector(`[data-game-id="${game.id}"]`)
          ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 120);
    }
  };

  const changeDensity = useCallback(
    (step: number) => {
      setDensity((current) => {
        const index = DENSITY_ORDER.indexOf(current) + step;
        return DENSITY_ORDER[Math.max(0, Math.min(DENSITY_ORDER.length - 1, index))];
      });
    },
    [setDensity],
  );

  // 基础图层的快捷键：只有没有弹窗时才会收到
  useKeyLayer((event) => {
    const key = event.key.toLowerCase();
    if ((isMod(event) && key === 'f') || (event.key === '/' && !isTyping(event))) {
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    } else if (isMod(event) && key === 'n') {
      event.preventDefault();
      openEditor({ game: null });
    }
  }, status === 'ready');

  // 粘贴图片：直接以它为封面新建
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (editorOpen.current || overlayOpen.current) return;
      const files = imageFilesFrom(event.clipboardData?.files);
      if (files.length === 0) return;
      event.preventDefault();
      openEditor({ game: null, files });
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [openEditor]);

  // 拖拽图片到窗口：dragover 会持续触发，停止触发一小段时间就认为拖走了
  useEffect(() => {
    let timer = 0;
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (editorOpen.current) return;
      setDragging(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setDragging(false), 150);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      // 无论落在哪里都阻止默认行为，否则 WebView 会直接打开这张图片
      event.preventDefault();
      window.clearTimeout(timer);
      setDragging(false);
      if (editorOpen.current) return;
      const files = imageFilesFrom(event.dataTransfer?.files);
      if (files.length === 0) {
        toast('只能添加图片文件', 'error');
        return;
      }
      openEditor({ game: null, files });
    };
    // 捕获阶段监听：先于编辑器里的拖放区域执行；编辑器打开时只阻止默认行为
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop, true);
    };
  }, [openEditor, toast]);

  // 滚动后让工具栏出现毛玻璃背景；Ctrl + 滚轮切换卡片大小
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setScrolled(el.scrollTop > 8);
    let last = 0;
    const onWheel = (event: WheelEvent) => {
      if (!isMod(event)) return;
      event.preventDefault();
      const now = performance.now();
      if (now - last < 220 || Math.abs(event.deltaY) < 4) return;
      last = now;
      changeDensity(event.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onWheel);
    };
  }, [status, changeDensity]);

  const menuItems: MenuItem[] = menu
    ? [
        { label: '查看详情', icon: <IconExpand size={15} />, shortcut: 'Enter', onSelect: () => openGame(menu.id) },
        {
          label: '编辑',
          icon: <IconEdit size={15} />,
          shortcut: 'E',
          onSelect: () => openEditor({ game: games.find((g) => g.id === menu.id) ?? null }),
        },
        { label: '删除', icon: <IconTrash size={15} />, danger: true, onSelect: () => requestDelete(menu.id) },
      ]
    : [];

  if (status === 'loading') return <Splash />;
  if (status === 'error') {
    return (
      <div className="fatal">
        <span className="fatal-icon">
          <IconWarning size={26} />
        </span>
        <h2>资料库打开失败</h2>
        <p>{error}</p>
        <p className="fatal-hint">为了不覆盖你的数据，在问题解决前不会写入任何内容。</p>
        <div className="fatal-actions">
          <button className="btn btn-ghost" onClick={() => void backend.openDataDir()}>
            <IconFolder size={16} />
            打开数据文件夹
          </button>
          <button className="btn btn-primary" onClick={() => void store.load()}>
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <motion.div className="scroller" ref={scrollRef} layoutScroll>
        <Toolbar
          total={games.length}
          shown={visible.length}
          average={average}
          query={query}
          onQuery={setQuery}
          sort={sort}
          onSort={setSort}
          density={density}
          onDensity={setDensity}
          onAdd={() => openEditor({ game: null })}
          searchRef={searchRef}
          scrolled={scrolled}
        />
        {games.length === 0 ? (
          <EmptyLibrary onAdd={() => openEditor({ game: null })} />
        ) : visible.length === 0 ? (
          <NoResults query={query} onClear={() => setQuery('')} />
        ) : (
          <GameGrid
            games={visible}
            density={density}
            liftedId={liftedId}
            highlightId={highlightId}
            onOpen={openGame}
            onMenu={openMenu}
          />
        )}
        {backend.kind === 'tauri' && games.length > 0 && (
          <footer className="library-footer">
            <button className="link-btn" onClick={() => void backend.openDataDir()}>
              <IconFolder size={14} />
              打开数据文件夹（备份时复制整个文件夹即可）
            </button>
          </footer>
        )}
      </motion.div>

      <AnimatePresence>
        {selected && (
          <GameDetail
            key={selected.id}
            game={selected}
            onClose={closeGame}
            onEdit={(id) => openEditor({ game: games.find((g) => g.id === id) ?? null })}
            onDelete={requestDelete}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editor && (
          <GameEditor
            key={editor.game?.id ?? 'new'}
            game={editor.game}
            files={editor.files}
            onClose={() => setEditor(null)}
            onSaved={onSaved}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleting && (
          <ConfirmDialog
            title={`删除《${deleting.name || '未命名'}》？`}
            message="这条记录和它的封面、截图都会被删除，无法恢复。"
            confirmText="删除"
            tone="danger"
            onConfirm={() => void confirmDelete()}
            onCancel={() => setDeleting(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {menu && (
          <ContextMenu
            key={`${menu.id}-${menu.x}-${menu.y}`}
            x={menu.x}
            y={menu.y}
            items={menuItems}
            onClose={() => setMenu(null)}
          />
        )}
      </AnimatePresence>

      <DropOverlay visible={dragging} />
    </>
  );
}
