import type { Backend } from './backend';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

/**
 * 浏览器预览用的内存后端：刷新即重置。
 * 默认生成一批演示数据；地址带上 ?empty 可以查看空库状态。
 */
export async function createWebBackend(): Promise<Backend> {
  const images = new Map<string, string>();
  let library: string | null = null;

  const put = (name: string, blob: Blob) => {
    const old = images.get(name);
    if (old) URL.revokeObjectURL(old);
    images.set(name, URL.createObjectURL(blob));
  };

  return {
    kind: 'web',
    async loadLibrary() {
      if (library !== null) return library;
      if (new URLSearchParams(location.search).has('empty')) {
        library = JSON.stringify({ version: 1, games: [] });
      } else {
        const { buildDemoLibrary } = await import('./demo');
        library = JSON.stringify({ version: 1, games: await buildDemoLibrary(put) });
      }
      return library;
    },
    async saveLibrary(json) {
      library = json;
    },
    async saveImage(name, blob) {
      put(name, blob);
    },
    async deleteImages(names) {
      for (const name of names) {
        const url = images.get(name);
        if (url) URL.revokeObjectURL(url);
        images.delete(name);
      }
    },
    imageUrl: (name) => images.get(name) ?? BLANK,
    async openDataDir() {},
  };
}
