/** Collects the food pictures the app uses into one file, public/food.svg. Run again after changing an icon in the catalog. */
import { readFileSync, writeFileSync } from 'node:fs';
import { STAPLES, STARTER_CARTS } from '../src/engine/catalog.ts';

const set = JSON.parse(readFileSync('node_modules/@iconify-json/fluent-emoji-flat/icons.json', 'utf8'));
const names = [...new Set([...STAPLES.map((s) => s.icon), ...STARTER_CARTS.map((c) => c.icon), 'label'])].sort();
const symbols = names.map((n) => {
  const icon = set.icons[n] ?? set.icons[set.aliases?.[n]?.parent];
  if (!icon) throw new Error(`No picture named ${n}`);
  // Some pictures name parts of themselves; the picture's own name keeps those apart in one file.
  const body = icon.body.replace(/\bid="([^"]+)"/g, `id="${n}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${n}-$1)`).replace(/href="#([^"]+)"/g, `href="#${n}-$1"`);
  return `<symbol id="${n}" viewBox="0 0 ${icon.width ?? set.width ?? 32} ${icon.height ?? set.height ?? 32}">${body}</symbol>`;
});
writeFileSync('public/food.svg', `<svg xmlns="http://www.w3.org/2000/svg"><!-- Fluent Emoji by Microsoft, MIT license: https://github.com/microsoft/fluentui-emoji -->\n${symbols.join('\n')}\n</svg>\n`);
console.log(names.length, 'pictures');
