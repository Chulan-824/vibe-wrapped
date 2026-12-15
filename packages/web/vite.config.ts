import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.BUILD_SINGLEFILE === '1';

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(isSingleFile ? [viteSingleFile()] : [])],
  ...(isSingleFile
    ? {
        build: {
          outDir: 'dist-standalone',
          emptyOutDir: true,
        },
      }
    : {}),
  server: {
    port: 5178,
    strictPort: false,
  },
});
