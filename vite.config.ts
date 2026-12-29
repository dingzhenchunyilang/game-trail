import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri 开发时固定使用 1420 端口，见 src-tauri/tauri.conf.json
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    // Windows 上的 WebView2 始终是新版 Chromium
    target: 'es2022',
    sourcemap: false,
  },
});
