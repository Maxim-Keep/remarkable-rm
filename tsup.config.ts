import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    sourcemap: true,
    shims: true,
    external: ['fs', 'path', '@resvg/resvg-js', 'sharp'],
  },
  {
    entry: { index: 'src/browser.ts' },
    format: ['iife'],
    globalName: 'RemarkableRM',
    sourcemap: true,
    platform: 'browser',
    outExtension: () => ({ js: '.global.js' }),
  },
]);
