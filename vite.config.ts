import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/pages/popup/popup.html'),
        sidepanel: resolve(__dirname, 'src/pages/sidepanel/sidepanel.html'),
        devtools: resolve(__dirname, 'src/pages/devtools/devtools.html'),
        panel: resolve(__dirname, 'src/pages/devtools/panel.html'),
        annotator: resolve(__dirname, 'src/pages/annotator/annotator.html'),
        recorder: resolve(__dirname, 'src/pages/recorder/recorder.html')
      }
    }
  }
});
