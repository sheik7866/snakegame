import { build } from 'esbuild';
import { mkdirSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const outfile = 'node_modules/.cache/wc26-tests.mjs';

rmSync('node_modules/.cache/wc26-tests', { recursive: true, force: true });
mkdirSync('node_modules/.cache/wc26-tests', { recursive: true });

await build({
  entryPoints: ['tests/tournament.test.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outfile
});

await import(pathToFileURL(outfile).href);
