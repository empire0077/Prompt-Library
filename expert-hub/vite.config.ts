import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** "vite build --mode demo" builds a page that runs on its own: no server, data kept in the browser. */
export default defineConfig(({ mode }) =>
  mode === 'demo'
    ? { plugins: [react()], root: 'demo', base: './', publicDir: '../public', build: { outDir: '../dist-demo', emptyOutDir: true, assetsInlineLimit: 0, modulePreload: false } }
    : { plugins: [react()], build: { outDir: 'dist' } });
