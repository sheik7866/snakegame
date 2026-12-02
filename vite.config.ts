import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the built app works on GitHub Pages, Netlify, or any static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3001,
    strictPort: false,
    // Per-process preview hostname (never hardcoded, never a blanket allowlist).
    allowedHosts: process.env.VITE_PREVIEW_HOST ? [process.env.VITE_PREVIEW_HOST] : undefined
  },
  build: {
    outDir: 'dist',
    target: 'es2020'
  }
});
