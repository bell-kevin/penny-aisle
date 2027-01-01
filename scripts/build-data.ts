/**
 * Builds the site's data files in public/data/ from:
 *   data/stores.json     the store list (scripts/update-stores.ts)
 *   data/corners.json    where the ones without an address are (scripts/update-corners.ts)
 *   data/averages.json   official averages (scripts/update-averages.ts)
 *   data/adverts.json    the average store ad (scripts/update-adverts.ts)
 *   Open Prices          today's download of all prices (Open Food Facts)
 *   Census gazetteer     the middle of each ZIP code
 *
 *   node scripts/build-data.ts [data folder] [output folder]
 *
 * Downloads are kept in the data folder's "cache" while it exists, so trying
 * something out doesn't fetch them again.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, inflateRawSync } from 'node:zlib';
import { adRegionOf } from '../src/engine/adverts.ts';
import type { Adverts } from '../src/engine/adverts.ts';
import { regionOf } from '../src/engine/area.ts';
import type { AreaFile, GoodRow, PriceRow } from '../src/engine/area.ts';
import { STAPLE, STAPLES } from '../src/engine/catalog.ts';
import { tileName } from '../src/engine/geo.ts';
import { matchStaple, productSize, toDim } from '../src/engine/match.ts';
import type { Product } from '../src/engine/match.ts';
import { tidyStreet } from '../src/engine/street.ts';
import { MAX_DAYS, dayOf, impossible, median, today } from '../src/engine/prices.ts';

const DATA = process.argv[2] ?? 'data';
const OUT = process.argv[3] ?? 'public/data';
const NOW = today(new Date());

async function download(url: string, name: string): Promise<Buffer> {
  const cached = join(DATA, 'cache', name);
  if (existsSync(cached)) return readFileSync(cached);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'penny-aisle/1.0' }, signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      if (existsSync(join(DATA, 'cache'))) writeFileSync(cached, body);
      return body;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 15000 * attempt));
    }
  }
}

/** Reads gzipped JSON lines without ever holding the whole text as one string. */
function* rows<T>(gz: Buffer): Generator<T> {
  const raw = gunzipSync(gz);
  let from = 0;
  while (from < raw.length) {
    let to = raw.indexOf(10, from);
    if (to < 0) to = raw.length;
    if (to > from) yield JSON.parse(raw.toString('utf8', from, to)) as T;
    from = to + 1;
  }
}

interface OpenLocation {
  id: number;
  type: string;
  osm_id: number;
  osm_type: string;
  osm_name: string | null;
  osm_brand: string | null;
  osm_display_name: string | null;
  osm_address_postcode: string | null;
  osm_address_city: string | null;
  osm_address_country_code: string | null;
  osm_lat: number | string | null;
  osm_lon: number | string | null;
}
interface OpenProduct {
  id: number;
  code: string;
  product_name: string | null;
  brands: string | null;
  quantity: string | null;
  product_quantity: number | null;
  product_quantity_unit: string | null;
  categories_tags: string[] | null;
}
interface OpenPrice {
  product_id: number | null;
  location_id: number | null;
  type: string;
  product_name: string | null;
  category_tag: string | null;
  price: number | string;
  price_is_discounted: boolean | null;
  price_without_discount: number | string | null;
  discount_type: string | null;
  price_per: string | null;
  currency: string;
  date: string | null;
  duplicate_of: number | null;
}

type SourceStore = [string, string, number, number, string, string, string, string];

const STATE_NAMES: Record<string, string> = Object.fromEntries(
  'Alabama:AL,Alaska:AK,Arizona:AZ,Arkansas:AR,California:CA,Colorado:CO,Connecticut:CT,Delaware:DE,District of Columbia:DC,Florida:FL,Georgia:GA,Hawaii:HI,Idaho:ID,Illinois:IL,Indiana:IN,Iowa:IA,Kansas:KS,Kentucky:KY,Louisiana:LA,Maine:ME,Maryland:MD,Massachusetts:MA,Michigan:MI,Minnesota:MN,Mississippi:MS,Missouri:MO,Montana:MT,Nebraska:NE,Nevada:NV,New Hampshire:NH,New Jersey:NJ,New Mexico:NM,New York:NY,North Carolina:NC,North Dakota:ND,Ohio:OH,Oklahoma:OK,Oregon:OR,Pennsylvania:PA,Rhode Island:RI,South Carolina:SC,South Dakota:SD,Tennessee:TN,Texas:TX,Utah:UT,Vermont:VT,Virginia:VA,Washington:WA,West Virginia:WV,Wisconsin:WI,Wyoming:WY'
    .split(',').map((x) => x.split(':')),
);

/** "TRADER JOE'S CREAMY PB 16OZ" reads better as a product's own name; brand first unless the name has it. */
function label(p: OpenProduct, printed: string | null): string {
  const name = (p.product_name || printed || '').replace(/\s+/g, ' ').trim();
  const brand = (p.brands ?? '').split(',')[0].trim();
  const full = brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
  return full.slice(0, 70).trim();
}

const stores = JSON.parse(readFileSync(join(DATA, 'stores.json'), 'utf8')) as SourceStore[];
const corners: Record<string, string> = existsSync(join(DATA, 'corners.json')) ? JSON.parse(readFileSync(join(DATA, 'corners.json'), 'utf8')) : {};
const averages = JSON.parse(readFileSync(join(DATA, 'averages.json'), 'utf8')) as Record<string, Record<string, [number, number, string]>>;
const adverts: Adverts = existsSync(join(DATA, 'adverts.json')) ? JSON.parse(readFileSync(join(DATA, 'adverts.json'), 'utf8')) : {};

console.log('Downloading Open Prices');
const base = 'https://prices.openfoodfacts.org/data/';
const [priceGz, placeGz, productGz] = await Promise.all(['prices.jsonl.gz', 'locations.jsonl.gz', 'products.jsonl.gz'].map((n) => download(base + n, n)));

const tiles = new Map<string, AreaFile & { votes: Record<string, number>; index: Map<string, number>; goodsAt: Map<string, number> }>();
const tileAt = (lat: number, lon: number) => {
  const name = tileName({ lat, lon });
  let t = tiles.get(name);
  if (!t) tiles.set(name, (t = { region: 'US', stores: [], goods: [], prices: [], votes: {}, index: new Map(), goodsAt: new Map() }));
  return t;
};
/** The map calls these food shops too. */
const NO_GROCERIES = /^(petco|gnc|general nutrition center|95 nutrition)\b/i;

function addStore([id, name, lat, lon, street, city, zip, state]: SourceStore) {
  const t = tileAt(lat, lon);
  if (t.index.has(id)) return;
  t.index.set(id, t.stores.length);
  t.stores.push([id, name, lat, lon, tidyStreet(street) || (corners[id] ?? ''), city, zip]);
  t.votes[state] = (t.votes[state] ?? 0) + 1;
}
stores.filter((s) => !NO_GROCERIES.test(s[1])).forEach(addStore);

const places = new Map<number, SourceStore>();
for (const l of rows<OpenLocation>(placeGz)) {
  if (l.osm_address_country_code !== 'US' || l.type !== 'OSM' || !l.osm_lat || !l.osm_lon) continue;
  const parts = (l.osm_display_name ?? '').split(', ');
  const state = STATE_NAMES[parts.findLast((p) => STATE_NAMES[p]) ?? ''] ?? '';
  const name = l.osm_name || l.osm_brand;
  if (!name || !state || NO_GROCERIES.test(name)) continue;
  const round = (n: number | string) => Math.round(Number(n) * 1e4) / 1e4;
  places.set(l.id, [`${l.osm_type[0].toLowerCase()}${l.osm_id}`, name, round(l.osm_lat), round(l.osm_lon), '', l.osm_address_city ?? '', (l.osm_address_postcode ?? '').slice(0, 5), state]);
}

const inUse: OpenPrice[] = [];
let usa = 0;
for (const p of rows<OpenPrice>(priceGz)) {
  if (p.currency !== 'USD' || !p.location_id || !places.has(p.location_id) || p.duplicate_of) continue;
  usa++;
  if (p.date && NOW - dayOf(p.date) <= MAX_DAYS && NOW >= dayOf(p.date) - 1) inUse.push(p);
}
const needed = new Set(inUse.map((p) => p.product_id));
const products = new Map<number, OpenProduct>();
for (const p of rows<OpenProduct>(productGz)) if (needed.has(p.id)) products.set(p.id, p);

const categoryStaple = new Map<string, string>();
for (const s of STAPLES) if (s.group === 'Produce' || s.group === 'Meat and fish') for (const t of s.tags?.split(' ') ?? []) if (!categoryStaple.has(t)) categoryStaple.set(t, s.id);

interface Found {
  place: SourceStore;
  good: GoodRow;
  cents: number;
  day: number;
  deal: 0 | 1 | 2;
  was: number;
}
const found: Found[] = [];
for (const p of inUse) {
  const place = places.get(p.location_id!)!;
  const cents = Math.round(Number(p.price) * 100);
  if (!(cents > 0 && cents < 100000)) continue;
  const was = p.price_without_discount ? Math.round(Number(p.price_without_discount) * 100) : 0;
  const deal = !p.price_is_discounted ? 0 : p.discount_type === 'LOYALTY_PROGRAM' ? 2 : 1;
  const common = { place, cents, day: dayOf(p.date!), deal, was: was > cents ? was : 0 } as const;
  if (p.type === 'CATEGORY') {
    const s = STAPLE.get(categoryStaple.get((p.category_tag ?? '').replace(/^\w\w:/, '')) ?? '');
    if (!s) continue;
    // Loose food is entered by the kilogram; shelves here say pounds.
    if (p.price_per === 'KILOGRAM' && s.dim === 'wt') found.push({ ...common, good: ['', '', s.id, 16, 'wt'], cents: Math.round(cents / 2.20462), was: Math.round(common.was / 2.20462) });
    else if (p.price_per === 'UNIT' && s.dim === 'ct') found.push({ ...common, good: ['', '', s.id, 1, 'ct'] });
    continue;
  }
  const q = p.product_id ? products.get(p.product_id) : undefined;
  if (!q || !/^\d{8,14}$/.test(q.code)) continue;
  const name = label(q, p.product_name);
  if (!name) continue;
  const about: Product = { name: q.product_name || p.product_name || '', brand: q.brands ?? '', quantity: q.quantity ?? '', amount: q.product_quantity, unit: q.product_quantity_unit, categories: q.categories_tags ?? [] };
  const size = productSize(about) ?? (p.product_name ? productSize({ name: p.product_name }) : null);
  const s = matchStaple(about, size);
  const amount = s ? toDim(s, size!)! : (size?.amount ?? 1);
  found.push({ ...common, good: [name, q.code, s?.id ?? '', amount, s ? s.dim : (size?.dim ?? 'ct')] });
}

// A typo in a package's size makes a price look ten times too good. What the
// official average, or most other prices, say decides what is believable.
const rates = new Map<string, number[]>();
for (const f of found) if (f.good[2]) rates.set(f.good[2], [...(rates.get(f.good[2]) ?? []), f.cents / f.good[3]]);
const rough: Record<string, number> = {};
for (const s of STAPLES) {
  const official = averages.US?.[s.id];
  const all = rates.get(s.id) ?? [];
  const value = official ? official[0] / official[1] : all.length >= 8 ? median(all) : null;
  if (value) rough[s.id] = Math.round(value * 100) / 100;
}
const strange = (f: Found) => {
  const normal = rough[f.good[2]];
  if (!f.good[2] || !normal) return false;
  const rate = f.cents / f.good[3];
  return impossible(rate, normal) || rate < normal * 0.4;
};

let used = 0;
let dropped = 0;
const last = new Map<string, Found>();
for (const f of found) {
  if (strange(f)) {
    dropped++;
    continue;
  }
  const key = `${f.place[0]}|${f.good[1]}|${f.good[2]}|${f.good[3]}`;
  const had = last.get(key);
  if (!had || had.day < f.day || (had.day === f.day && had.cents > f.cents)) last.set(key, f);
}
for (const f of last.values()) {
  addStore(f.place);
  const t = tileAt(f.place[2], f.place[3]);
  const key = `${f.good[1]}|${f.good[2]}|${f.good[3]}`;
  let g = t.goodsAt.get(key);
  if (g === undefined) {
    t.goodsAt.set(key, (g = t.goods.length));
    t.goods.push(f.good);
  }
  t.prices.push([t.index.get(f.place[0])!, g, f.cents, f.day, f.deal, f.was] as PriceRow);
  used++;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'area'), { recursive: true });
mkdirSync(join(OUT, 'zip'), { recursive: true });
const size: [string, number][] = [];
for (const [name, t] of tiles) {
  const state = Object.entries(t.votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  // One price that points at nothing would keep a whole region from loading. Better no update than that.
  if (t.prices.some(([store, good]) => !t.stores[store] || !t.goods[good])) throw new Error(`${name} has a price without its store`);
  // Everyday items first: a phone needs those at once, single products only when searched for.
  const body: AreaFile = { region: regionOf(state), ads: adRegionOf(state), stores: t.stores, goods: t.goods, prices: t.prices };
  const text = JSON.stringify(body);
  size.push([name, text.length]);
  writeFileSync(join(OUT, 'area', `${name}.json`), text);
}

console.log('ZIP codes');
const zip = await download('https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip', 'zcta.zip');
const zips: Record<string, Record<string, [number, number]>> = {};
for (const line of unzipFirst(zip).toString('utf8').split('\n').slice(1)) {
  const cols = line.split(/[|\t]/).map((c) => c.trim()).filter(Boolean);
  if (!/^\d{5}$/.test(cols[0] ?? '')) continue;
  const [lat, lon] = cols.slice(-2).map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lon)) (zips[cols[0].slice(0, 2)] ??= {})[cols[0].slice(2)] = [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000];
}
for (const [start, list] of Object.entries(zips)) writeFileSync(join(OUT, 'zip', `${start}.json`), JSON.stringify(list));

/** The only file in a zip archive. */
function unzipFirst(b: Buffer): Buffer {
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const dir = b.readUInt32LE(end + 16);
  const [method, packed, at] = [b.readUInt16LE(dir + 10), b.readUInt32LE(dir + 20), b.readUInt32LE(dir + 42)];
  const start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
  const body = b.subarray(start, start + packed);
  return method === 0 ? body : inflateRawSync(body);
}

const withPrices = new Set([...last.values()].map((f) => f.place[0]));
const biggest = [...last.values()].reduce<Record<string, number>>((n, f) => ({ ...n, [f.place[7]]: (n[f.place[7]] ?? 0) + 1 }), {});
const about = {
  built: new Date().toISOString().slice(0, 10),
  stores: [...tiles.values()].reduce((n, t) => n + t.stores.length, 0),
  openPrices: { inUSA: usa, used, storesWithPrices: withPrices.size, byState: Object.fromEntries(Object.entries(biggest).sort((a, b) => b[1] - a[1])) },
  zips: Object.values(zips).reduce((n, z) => n + Object.keys(z).length, 0),
};
writeFileSync(join(OUT, 'facts.json'), JSON.stringify({ about, averages, adverts, rough }));
console.log(JSON.stringify(about, null, 1), '\nleft out as unbelievable:', dropped, '\nbiggest files:', size.sort((a, b) => b[1] - a[1]).slice(0, 6));
if (stores.length < 20000 || about.zips < 30000 || used < 5000) throw new Error('That is far too little data; not publishing it.');
