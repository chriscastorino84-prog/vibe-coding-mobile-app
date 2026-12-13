// Builds the test app into dist/: index.html, app.js and exercises.json (the engine's exercise list, one record per line).
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', outfile: 'dist/app.js', jsx: 'automatic',
  alias: { 'node:crypto': './src/shims/crypto.ts' }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' });
copyFileSync('index.html', 'dist/index.html');
const { exercises } = JSON.parse(readFileSync('../../content/engine/exercises.json', 'utf8'));
writeFileSync('dist/exercises.json', `[\n${exercises.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
console.log(`built: ${exercises.length} exercises`);
