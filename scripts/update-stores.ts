/**
 * Writes data/stores.json: the grocery stores of the United States, from
 * OpenStreetMap. Asks for one state at a time and waits in between, because
 * the Overpass servers are shared and free. Runs twice a month (see data.yml).
 *
 *   node scripts/update-stores.ts [folder]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] ?? 'data';
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const STATES =
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');

/** Big stores that sell groceries but are tagged as something else. */
const ALSO = 'Walmart|Target|Meijer|Fred Meyer|Dollar General|Family Dollar|Dollar Tree|Costco|Sam.s Club|BJ.s|WinCo|Aldi|Lidl';

interface Element {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Record<string, string>;
}
/** id, name, latitude, longitude, street, city, ZIP, state */
export type StoreRow = [string, string, number, number, string, string, string, string];

const query = (state: string) => `[out:json][timeout:170];
area["ISO3166-2"="US-${state}"][admin_level=4]->.a;
(
  nwr["shop"~"^(supermarket|wholesale|grocery|greengrocer|health_food|food)$"](area.a);
  nwr["shop"~"^(department_store|variety_store|general|discount)$"]["name"~"^(${ALSO})"](area.a);
);
out center tags;`;

const AGENT = { 'User-Agent': 'penny-aisle/1.0' };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The main server says when it has room for this address again. Half a minute if it doesn't. */
async function room(): Promise<number> {
  try {
    const text = await (await fetch(SERVERS[0].replace('interpreter', 'status'), { headers: AGENT, signal: AbortSignal.timeout(20000) })).text();
    if (/slots? available now/i.test(text)) return 1;
    const waits = [...text.matchAll(/in (-?\d+) seconds/g)].map((m) => Number(m[1]));
    return waits.length ? Math.max(1, Math.min(...waits)) : 30;
  } catch {
    return 30;
  }
}

async function ask(state: string): Promise<Element[]> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const url = SERVERS[attempt === 3 ? 1 : 0];
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query(state) }), headers: AGENT, signal: AbortSignal.timeout(180000) });
      if (res.ok) {
        const body = (await res.json()) as { elements: Element[]; remark?: string };
        if (!body.remark && body.elements.length) return body.elements;
        console.log(state, 'answered without stores', body.remark ?? '');
      } else console.log(state, 'answered', res.status);
    } catch (e) {
      console.log(state, String(e));
    }
    await wait(1000 * Math.min(120, (await room()) + 3 + 5 * attempt));
  }
  throw new Error(`No answer for ${state}`);
}

const CLOSED = /closed|vacant|former/i;

function row(e: Element, state: string): StoreRow | null {
  const t = e.tags;
  const name = (t.name ?? t.brand ?? '').trim();
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  if (!name || lat === undefined || lon === undefined || CLOSED.test(name) || t.disused === 'yes' || t['disused:shop']) return null;
  if (t.shop === 'wholesale' && !/costco|sam|bj|restaurant depot|smart|chef|cash|warehouse|food/i.test(`${name} ${t.brand ?? ''} ${t.wholesale ?? ''}`)) return null;
  const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  return [`${e.type[0]}${e.id}`, name.slice(0, 60), round(lat), round(lon), street.slice(0, 60), (t['addr:city'] ?? '').slice(0, 40), (t['addr:postcode'] ?? '').slice(0, 5), state];
}

/** A shop is sometimes drawn twice, as a dot and as a building. Keep one of two with the same name within about 150 yards. */
function once(rows: StoreRow[]): StoreRow[] {
  const out: StoreRow[] = [];
  const cells = new Map<string, StoreRow[]>();
  const word = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
  for (const r of [...rows].sort((a, b) => Number(b[4] !== '') - Number(a[4] !== ''))) {
    const [y, x] = [Math.round(r[2] * 500), Math.round(r[3] * 500)];
    let twin = false;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const o of cells.get(`${y + i},${x + j}`) ?? [])
          if (word(o[1]) === word(r[1]) && Math.abs(o[2] - r[2]) < 0.0015 && Math.abs(o[3] - r[3]) < 0.002) twin = true;
    if (twin) continue;
    out.push(r);
    cells.set(`${y},${x}`, [...(cells.get(`${y},${x}`) ?? []), r]);
  }
  return out;
}

mkdirSync(OUT, { recursive: true });
const file = join(OUT, 'stores.json');
const before: StoreRow[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const fresh = new Map<string, StoreRow[]>();

/** Written after every state, so a run that gets cut off still counts for something. */
function save(): StoreRow[] {
  const every = STATES.flatMap((state) => fresh.get(state) ?? before.filter((r) => r[7] === state));
  // A building on a state line is in both states' answers.
  const all = [...new Map(every.map((r) => [r[0], r])).values()];
  all.sort((a, b) => a[2] - b[2] || a[3] - b[3] || (a[0] < b[0] ? -1 : 1));
  writeFileSync(file, '[\n' + all.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
  return all;
}

let missed = STATES;
// Whoever didn't get an answer the first time gets a second try at the end.
for (let round = 0; round < 2 && missed.length; round++) {
  const again: string[] = [];
  for (const state of missed) {
    const old = before.filter((r) => r[7] === state);
    try {
      const rows = once((await ask(state)).map((e) => row(e, state)).filter((r): r is StoreRow => r !== null));
      // A state that suddenly lost a third of its stores is a bad answer, not news.
      if (rows.length >= old.length * 0.67) fresh.set(state, rows);
      save();
      console.log(state, rows.length, 'stores, had', old.length);
    } catch (e) {
      again.push(state);
      console.log(String(e));
    }
    await wait(5000);
  }
  missed = again;
}
if (missed.length) console.log('Kept as they were:', missed.join(' '));
const all = save();
console.log('Wrote', all.length, 'stores');
if (missed.some((state) => !before.some((r) => r[7] === state))) throw new Error('Some states have no stores at all yet. Run this again.');
