import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes sw.js from src/sw.js once the site is built, filling in the list of
 * files to keep on the phone and a version made from what's in them. Prices and
 * the readers of barcodes and receipts are kept only once they have been used.
 */
function offlineCopy(): Plugin {
  let out = 'dist';
  let root = '.';
  return {
    name: 'penny-aisle-offline',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      out = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const all = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name))
        .filter((f) => !f.includes('/data/') && !/latin-ext|vietnamese/.test(f))
        .sort();
      const isReader = (f: string) => /\.(onnx|wasm)$/.test(f);
      const files = all.filter((f) => !isReader(f));
      const list = (names: string[]) => JSON.stringify(names.map((f) => './' + f.slice(out.length + 1).replaceAll('\\', '/')));
      const hash = createHash('sha256');
      for (const f of files) hash.update(f.slice(out.length)).update(readFileSync(f));
      const source = readFileSync(join(root, 'src/sw.js'), 'utf8')
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace("['__FILES__']", list(files))
        .replace("['__READER__']", list(all.filter(isReader)));
      writeFileSync(join(out, 'sw.js'), source);
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineCopy()],
  // Relative asset paths, so the same build works at
  // bell-kevin.github.io/penny-aisle/ or at a domain's root.
  base: './',
  worker: { format: 'es' },
  build: { assetsInlineLimit: 0 },
});
