/**
 * Writes data/averages.json: what everyday items cost on average, from the US
 * Bureau of Labor Statistics (public domain), for each of its four regions and
 * the whole country. New figures come out once a month.
 *
 *   node scripts/update-averages.ts [folder]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STAPLES } from '../src/engine/catalog.ts';

const OUT = process.argv[2] ?? 'data';
const AREAS = { US: '0000', Northeast: '0100', Midwest: '0200', South: '0300', West: '0400' } as const;
/** Older than this, a figure is no longer a fair picture. */
const MAX_MONTHS = 14;

export type Averages = Record<string, Record<string, [cents: number, amount: number, month: string]>>;

interface Answer {
  status: string;
  message: string[];
  Results?: { series: { seriesID: string; data: { year: string; period: string; value: string }[] }[] };
}

const wanted = Object.entries(AREAS).flatMap(([area, code]) => STAPLES.filter((s) => s.bls).map((s) => ({ area, item: s.id, amount: s.bls![1], id: `APU${code}${s.bls![0]}` })));
const ids = [...new Set(wanted.map((w) => w.id))];
const newest = new Map<string, [cents: number, month: string]>();
const now = new Date();

for (let i = 0; i < ids.length; i += 25) {
  const res = await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'penny-aisle/1.0' },
    body: JSON.stringify({ seriesid: ids.slice(i, i + 25), startyear: String(now.getFullYear() - 1), endyear: String(now.getFullYear()) }),
    signal: AbortSignal.timeout(60000),
  });
  const body = (await res.json()) as Answer;
  if (body.status !== 'REQUEST_SUCCEEDED') throw new Error(`BLS: ${body.status} ${body.message?.join(' ')}`);
  for (const s of body.Results?.series ?? []) {
    const point = s.data.find((d) => /^M(0[1-9]|1[0-2])$/.test(d.period) && Number(d.value) > 0);
    if (!point) continue;
    const month = `${point.year}-${point.period.slice(1)}`;
    const age = (now.getFullYear() - Number(point.year)) * 12 + now.getMonth() + 1 - Number(point.period.slice(1));
    if (age <= MAX_MONTHS) newest.set(s.seriesID, [Math.round(Number(point.value) * 1000) / 10, month]);
  }
}

const out: Averages = {};
for (const w of wanted) {
  const hit = newest.get(w.id);
  if (hit) (out[w.area] ??= {})[w.item] = [hit[0], w.amount, hit[1]];
}
const count = Object.values(out).reduce((n, a) => n + Object.keys(a).length, 0);
const file = join(OUT, 'averages.json');
if (count < 40 && existsSync(file)) throw new Error(`Only ${count} averages came back; keeping the ones from ${Object.keys(JSON.parse(readFileSync(file, 'utf8'))).join(', ')}`);
mkdirSync(OUT, { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
for (const [area, items] of Object.entries(out)) console.log(area, Object.keys(items).length, 'items');
console.log('No average for', [...new Set(wanted.filter((w) => w.area === 'US' && !newest.has(w.id)).map((w) => w.item))].join(', ') || 'none');
