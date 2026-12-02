import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        features: resolve(__dirname, 'features.html'),
        whyUs: resolve(__dirname, 'why-us.html'),
        manifesto: resolve(__dirname, 'manifesto.html'),
        download: resolve(__dirname, 'download.html'),
      },
    },
  },
});
