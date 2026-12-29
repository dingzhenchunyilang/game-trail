/** 存储层接口：桌面端走 Tauri，浏览器里走内存（仅用于预览界面） */
export interface Backend {
  readonly kind: 'tauri' | 'web';
  loadLibrary(): Promise<string>;
  saveLibrary(json: string): Promise<void>;
  saveImage(name: string, data: Blob): Promise<void>;
  deleteImages(names: string[]): Promise<void>;
  imageUrl(name: string): string;
  openDataDir(): Promise<void>;
}

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function createBackend(): Promise<Backend> {
  if (isTauri) {
    const { createTauriBackend } = await import('./backend-tauri');
    return createTauriBackend();
  }
  const { createWebBackend } = await import('./backend-web');
  return createWebBackend();
}
