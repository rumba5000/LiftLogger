import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained dist/index.html (JS and CSS inlined) for the claude.ai artifact.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', cssCodeSplit: false, assetsInlineLimit: 100_000_000, modulePreload: { polyfill: false } },
});
