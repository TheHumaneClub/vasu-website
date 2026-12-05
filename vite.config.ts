import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        features: resolve(__dirname, 'features.html'),
        index2: resolve(__dirname, 'index2.html'),
        index4: resolve(__dirname, 'index4.html'),
      },
    },
  },
});
