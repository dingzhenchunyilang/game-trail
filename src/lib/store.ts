import { useSyncExternalStore } from 'react';
import type { Backend } from './backend';
import { gameImageFiles, parseLibrary, serializeLibrary } from './library';
import type { Game } from './types';

export interface LibrarySnapshot {
  status: 'loading' | 'ready' | 'error';
  games: Game[];
  error: string | null;
}

export interface LibraryStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): LibrarySnapshot;
  load(): Promise<void>;
  add(game: Game): Promise<void>;
  update(game: Game): Promise<void>;
  remove(id: string): Promise<void>;
  /** 等待所有排队中的写入完成 */
  flush(): Promise<void>;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return '未知错误';
}

export function createLibraryStore(backend: Backend): LibraryStore {
  let snapshot: LibrarySnapshot = { status: 'loading', games: [], error: null };
  const listeners = new Set<() => void>();
  // 写入严格按顺序进行；某次失败不影响后面的写入
  let chain: Promise<void> = Promise.resolve();
  let loading: Promise<void> | null = null;

  const emit = (next: Partial<LibrarySnapshot>) => {
    snapshot = { ...snapshot, ...next };
    listeners.forEach((listener) => listener());
  };

  const persist = (games: Game[]): Promise<void> => {
    const data = serializeLibrary(games);
    const run = chain.then(() => backend.saveLibrary(data));
    chain = run.catch(() => undefined);
    return run;
  };

  const commit = (games: Game[]) => {
    if (snapshot.status !== 'ready') {
      return Promise.reject(new Error('资料库尚未加载，无法保存'));
    }
    emit({ games });
    return persist(games);
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    load() {
      loading ??= (async () => {
        try {
          const games = parseLibrary(await backend.loadLibrary());
          emit({ status: 'ready', games, error: null });
        } catch (error) {
          emit({ status: 'error', error: errorMessage(error) });
        } finally {
          loading = null;
        }
      })();
      return loading;
    },
    add: (game) => commit([game, ...snapshot.games]),
    update: (game) => commit(snapshot.games.map((g) => (g.id === game.id ? game : g))),
    async remove(id) {
      const target = snapshot.games.find((g) => g.id === id);
      if (!target) return;
      await commit(snapshot.games.filter((g) => g.id !== id));
      // 资料库保存成功后再删图片，保存失败时图片还在
      await backend.deleteImages(gameImageFiles(target)).catch(() => undefined);
    },
    flush: () => chain,
  };
}

export function useLibrary(store: LibraryStore): LibrarySnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
