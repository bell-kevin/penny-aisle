/**
 * Writes data/corners.json: where a store is when the map has no address for
 * it, such as "Main St & 2nd Ave". More than a quarter of the stores have none,
 * and two of the same chain can't be told apart by their distance alone.
 *
 *   node scripts/update-corners.ts [folder]
 *
 * Asks OpenStreetMap for the roads around the stores it hasn't looked up
 * before: a few dozen new ones each time. It never looks up more than a
 * thousand in one run, because the Overpass servers are shared; the next run
 * carries on. The first 19,000 came from Geofabrik's downloads instead, with
 * the same rules.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { corner, tidyStreet } from '../src/engine/street.ts';
import type { Road } from '../src/engine/street.ts';
import { askOverpass, wait } from './overpass.ts';
import type { StoreRow } from './update-stores.ts';

const OUT = process.argv[2] ?? 'data';
const MOST = 1000;
const BATCH = 80;

interface Way {
  tags?: Record<string, string>;
  geometry?: ({ lat: number; lon: number } | null)[];
}

const KIND = { n: 'node', w: 'way', r: 'relation' } as const;
function query(stores: StoreRow[]): string {
  const ids = (['n', 'w', 'r'] as const).flatMap((k) => {
    const list = stores.filter((s) => s[0][0] === k).map((s) => s[0].slice(1));
    return list.length ? [`${KIND[k]}(id:${list.join()});`] : [];
  });
  return `[out:json][timeout:120];
(${ids.join('')})->.s;
way(around.s:200)["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street)$"];
out tags geom;`;
}

const stores = JSON.parse(readFileSync(join(OUT, 'stores.json'), 'utf8')) as StoreRow[];
const file = join(OUT, 'corners.json');
const before: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const without = stores.filter((s) => !tidyStreet(s[4]));
// Stores that are gone, or have an address by now, drop out of the file here.
const known = new Map(without.flatMap((s) => (s[0] in before ? [[s[0], before[s[0]]] as const] : [])));
const save = () => writeFileSync(file, '{\n' + [...known].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, at]) => `${JSON.stringify(id)}:${JSON.stringify(at)}`).join(',\n') + '\n}\n');

// Neighbors go together, so that they share roads and the server reads less.
const square = (s: StoreRow) => `${s[7]} ${Math.floor(s[2] * 2)} ${Math.floor(s[3] * 2)}`;
const open = without.filter((s) => !known.has(s[0])).sort((a, b) => (square(a) < square(b) ? -1 : square(a) > square(b) ? 1 : a[3] - b[3]));
console.log(without.length, 'stores without an address,', open.length, 'to look up');

let missed = 0;
for (let i = 0; i < Math.min(open.length, MOST); i += BATCH) {
  const batch = open.slice(i, i + BATCH);
  try {
    const roads: Road[] = (await askOverpass<Way>(`${batch[0][7]} ${i}`, query(batch))).flatMap(({ tags, geometry }) => {
      const name = tags?.name ?? tags?.ref;
      return name && geometry ? [{ name, kind: tags!.highway, points: geometry.flatMap((p) => (p ? [[p.lat, p.lon] as [number, number]] : [])) }] : [];
    });
    // Two hundred roads for each of eighty stores is little work, so nothing here is clever.
    for (const s of batch) known.set(s[0], corner([s[2], s[3]], roads));
    save();
  } catch (e) {
    missed++;
    console.log(String(e));
    if (missed === 3) break;
  }
  if (i % (BATCH * 4) === 0) console.log(i + batch.length, 'of', open.length, batch.slice(0, 3).map((s) => `${s[1]}: ${known.get(s[0])}`).join('; '));
  await wait(2000);
}
save();
const named = [...known.values()].filter(Boolean).length;
console.log('Named', named, 'of', without.length, 'and', without.length - known.size, 'are still to do');
