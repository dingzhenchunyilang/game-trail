import { createContext, useContext } from 'react';
import type { Backend } from './backend';
import type { LibraryStore } from './store';

export type ToastTone = 'success' | 'error' | 'info';

export interface AppServices {
  backend: Backend;
  store: LibraryStore;
  toast(message: string, tone?: ToastTone): void;
}

export const AppContext = createContext<AppServices | null>(null);

export function useApp(): AppServices {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp 必须在 AppContext 内使用');
  return value;
}
