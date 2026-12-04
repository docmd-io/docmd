import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function build() {
  const esmDir = path.resolve(__dirname, 'dist/mermaid');
  fs.rmSync(esmDir, { recursive: true, force: true });

  // 1. Default production build: ESM code-split so pages only download the
  //    specific diagram grammar(s) used on the page (~85-90% smaller payload).
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, 'src/client.ts')],
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    outdir: esmDir,
    entryNames: 'init-mermaid',
    chunkNames: 'chunks/[name]-[hash]',
  });

  // 2. Classic single-file IIFE fallback for `--offline` (`file://`) builds
  //    where browsers block `<script type="module">` due to file:// CORS.
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, 'src/client.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    outfile: path.resolve(__dirname, 'dist/init-mermaid.js'),
  });

  console.log('Mermaid ESM code-split + offline IIFE bundles built to dist/');
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
