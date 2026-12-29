import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import type { Backend } from './backend';

interface Paths {
  dataDir: string;
  imagesDir: string;
}

export async function createTauriBackend(): Promise<Backend> {
  const paths = await invoke<Paths>('get_paths');
  const sep = paths.imagesDir.includes('\\') ? '\\' : '/';
  const urls = new Map<string, string>();

  return {
    kind: 'tauri',
    loadLibrary: () => invoke<string>('load_library'),
    saveLibrary: (data) => invoke<void>('save_library', { data }),
    async saveImage(name, blob) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await invoke<void>('save_image', bytes, { headers: { 'x-file-name': name } });
    },
    async deleteImages(names) {
      if (names.length === 0) return;
      await invoke<void>('delete_images', { names });
      for (const name of names) urls.delete(name);
    },
    imageUrl(name) {
      const cached = urls.get(name);
      if (cached) return cached;
      const url = convertFileSrc(paths.imagesDir + sep + name);
      urls.set(name, url);
      return url;
    },
    openDataDir: () => invoke<void>('open_data_dir'),
  };
}
