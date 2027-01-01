import type { Dim } from './units.ts';

/**
 * What supermarkets advertise food for, from the weekly retail reports of the
 * US Department of Agriculture. They come as PDF files. This reads the words
 * of such a file by where they stand on the page: a number belongs to the
 * column whose heading it is under, and text below a row belongs to that row.
 */
export interface Word {
  x: number;
  y: number;
  /** The word's right edge. */
  to: number;
  text: string;
}

/** The regions of these reports. Utah is in the Southwest here, not in the "West" of the monthly averages. */
export type AdRegion = 'Northeast' | 'Southeast' | 'Midwest' | 'South Central' | 'Southwest' | 'Northwest' | 'Alaska' | 'Hawaii' | 'US';

export const AD_STATES: Record<Exclude<AdRegion, 'US'>, string> = {
  Northeast: 'CT DE MA MD ME NH NJ NY PA RI VT',
  Southeast: 'AL FL GA MS NC SC TN VA WV',
  Midwest: 'IA IL IN KY MI MN ND NE OH SD WI',
  'South Central': 'AR CO KS LA MO NM OK TX',
  Southwest: 'AZ CA NV UT',
  Northwest: 'ID MT OR WA WY',
  Alaska: 'AK',
  Hawaii: 'HI',
};

export function adRegionOf(state: string): AdRegion {
  for (const [region, states] of Object.entries(AD_STATES)) if (states.split(' ').includes(state)) return region as AdRegion;
  return 'US';
}

export type Report = 'beef' | 'pork' | 'chicken' | 'turkey' | 'eggs' | 'dairy' | 'produce';

/** One line of a report for one region. Dollars, as printed. */
export interface AdRow {
  report: Report;
  region: AdRegion;
  organic: boolean;
  /** What it is: "Breast, Boneless/Skinless, Value", or "Apples Gala". */
  name: string;
  /** What the price is for: "Per lb", "3 lb bag", "each". */
  pack: string;
  /** Meat and eggs: how the animals were kept. */
  kept: string;
  /** Meat and eggs: fresh, frozen or prepared. */
  state: string;
  ads: number;
  low: number;
  high: number;
  avg: number;
}

const NAMES: Record<string, AdRegion> = Object.fromEntries(Object.keys(AD_STATES).map((r) => [r.toUpperCase(), r as AdRegion]));

/** Pages of words out of what "pdftotext -bbox" writes. */
export function readWords(html: string): Word[][] {
  const plain = (t: string) => t.replace(/&(lt|gt|quot|apos|amp);/g, (_, n: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]!);
  return html
    .split('<page ')
    .slice(1)
    .map((page) => [...page.matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="[-\d.]+">([^<]*)<\/word>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), to: Number(m[3]), text: plain(m[4]) })));
}

/** "12/26/2026 to 1/7/2027" on the first page: the last day any of these ads runs, as 2027-01-07. */
export function lastDay(pages: Word[][]): string | null {
  const text = (pages[0] ?? []).map((w) => w.text).join(' ');
  const m = /ending\s+during\s+the\s+period\s+of\s+[\d/]+\s+to\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(text);
  return m && `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

interface Line {
  y: number;
  words: Word[];
}

function linesOf(words: Word[]): Line[] {
  const lines: Line[] = [];
  for (const w of [...words].sort((a, b) => a.y - b.y)) {
    const last = lines.at(-1);
    if (last && w.y - last.y < 2.5) last.words.push(w);
    else lines.push({ y: w.y, words: [w] });
  }
  for (const l of lines) l.words.sort((a, b) => a.x - b.x);
  return lines;
}

/** The middles of one region's number columns. */
interface Band {
  range: number | null;
  ads: number;
  avg: number;
  /** Anything else with a heading there, which is not ours to read. */
  other: number | null;
}

const middle = (w: Word) => (w.x + w.to) / 2;
const money = (t: string) => (/^\d{1,3}\.\d\d$/.test(t) ? Number(t) : null);
const count = (t: string) => (/^(\d{1,3}(,\d{3})+|\d{1,5})$/.test(t) ? Number(t.replace(/,/g, '')) : null);

/** Reads a heading line into number columns, one set for each region or period. */
function bandsOf(words: Word[]): Band[] {
  const bands: { range: number | null; ads: number | null; avg: number | null; other: number | null }[] = [];
  const fresh = (range: number | null) => bands.push({ range, ads: null, avg: null, other: null });
  words.forEach((w, i) => {
    const b = bands.at(-1);
    if (w.text === 'Price' && words[i + 1]?.text !== 'Unit') {
      const wide = words[i + 1]?.text === 'Range' ? words[i + 1]! : w;
      // On meat reports the range follows the number of stores. Elsewhere it starts a new region.
      if (b && b.ads !== null && b.avg === null) b.range = (w.x + wide.to) / 2;
      else fresh(middle(w));
    } else if (w.text === 'Stores' || w.text === 'Number') {
      if (!b || b.ads !== null) fresh(null);
      bands.at(-1)!.ads = middle(w);
    } else if (w.text === 'Wtd' && b) {
      const next = words[i + 1];
      b.avg = next?.text === 'Avg' && next.x - w.to < 6 ? (w.x + next.to) / 2 : middle(w);
    } else if (w.text === '%' && b) b.other = middle(w);
  });
  return bands.filter((b): b is Band => b.ads !== null && b.avg !== null);
}

/** Where the text columns of the dairy and produce reports start: what, kind, pack. Their headings stand elsewhere. */
const STARTS: Partial<Record<Report, number[]>> = { dairy: [21, 82, 143], produce: [18.5, 79.5, 141] };
/** The national tables of the same reports. */
const WIDE: Partial<Record<Report, number[]>> = { dairy: [20, 82, 184], produce: [18, 151, 284] };

export function readReport(report: Report, pages: Word[][]): AdRow[] {
  const rows: AdRow[] = [];
  const meat = !STARTS[report];
  let regions: AdRegion[] = ['US'];
  let bands: Band[] = [];
  /** Meat reports: where the text columns start, by heading. */
  let columns: [name: string, x: number][] = [];
  let organic = false;

  for (const page of pages) {
    /** The rows of the line above, which text below it still belongs to. */
    let open: { rows: AdRow[]; cells: string[]; y: number } | null = null;
    let unit = '';
    if (meat) bands = [];
    const close = () => {
      if (open) finish(open.rows, open.cells);
      open = null;
    };
    for (const line of linesOf(page)) {
      const { words } = line;
      const text = words.map((w) => w.text).join(' ');
      if (/\bPage \d+/.test(text)) continue;
      if (/^Explanatory Notes|^REGIONAL DEFINITIONS/.test(text)) {
        close();
        return rows;
      }
      const title = /\b(NATIONAL|REGIONAL)\b.*\b(CONVENTIONAL|ORGANIC)\b/.exec(text);
      if (title) {
        close();
        organic = title[2] === 'ORGANIC';
        regions = title[1] === 'NATIONAL' ? ['US'] : [];
        bands = [];
        continue;
      }
      const one = /^([A-Z ]+?) REGION\b/.exec(text);
      const many = meat ? null : /^(?:[A-Z ]+ U\.S\.\s*)+$/.exec(text);
      if (one || many) {
        close();
        regions = one ? [NAMES[one[1]] ?? 'US'] : text.split('U.S.').map((n) => NAMES[n.trim()]).filter(Boolean);
        bands = [];
        if (one && !NAMES[one[1]]) regions = [];
        continue;
      }
      if (words.some((w) => w.text === 'Wtd') && words.some((w) => w.text === 'Stores' || w.text === 'Number')) {
        close();
        bands = bandsOf(words);
        if (meat) columns = words.flatMap((w, i) => (['Section', 'Quality', 'Item', 'Environment', 'Condition'].includes(w.text) ? [[w.text, w.x] as [string, number]] : w.text === 'Price' && words[i + 1]?.text === 'Unit' ? [['Unit', w.x] as [string, number]] : []));
        continue;
      }
      // The national tables set three periods side by side. The first one is this week.
      const national = regions[0] === 'US';
      if (!bands.length || (national ? bands.length !== 3 : bands.length !== regions.length)) continue;

      const first = bands[0];
      const edge = Math.min(first.range ?? Infinity, first.ads) - (first.range !== null && first.range < first.ads ? 30 : 16);
      const label = words.filter((w) => w.x < edge);
      const found = bands.map(() => ({ range: [] as number[], ads: [] as number[], avg: [] as number[], bad: false }));
      for (const w of words.filter((x) => x.x >= edge)) {
        let best = { far: 45, band: -1, column: '' };
        bands.forEach((b, i) => {
          for (const column of ['range', 'ads', 'avg', 'other'] as const) {
            const at = b[column];
            if (at !== null && Math.abs(at - middle(w)) < best.far) best = { far: Math.abs(at - middle(w)), band: i, column };
          }
        });
        if (best.band < 0 || best.column === 'other' || w.text === '-') continue;
        const at = found[best.band];
        const value = best.column === 'ads' ? count(w.text) : money(w.text);
        if (value === null) at.bad = true;
        else at[best.column as 'range' | 'ads' | 'avg'].push(value);
      }
      const starts = meat ? columns.map((c) => c[1]) : (national ? WIDE : STARTS)[report]!;
      const cells = starts.map(() => '');
      for (const w of label) {
        let i = starts.length - 1;
        while (i > 0 && w.x < starts[i] - 3) i--;
        cells[i] = `${cells[i]} ${w.text}`.trim();
      }
      const made: AdRow[] = [];
      found.forEach((f, i) => {
        if (!regions[i] || f.bad || f.ads.length !== 1 || f.avg.length !== 1) return;
        const [avg, low, high] = [f.avg[0], f.range[0] ?? f.avg[0], f.range[1] ?? f.range[0] ?? f.avg[0]];
        // The average can't lie outside what it is the average of.
        if (low > avg + 0.011 || high < avg - 0.011 || !(avg > 0) || !f.ads[0]) return;
        made.push({ report, region: regions[i], organic, name: '', pack: '', kept: '', state: '', ads: f.ads[0], low, high, avg });
      });
      if (found.some((f) => f.ads.length || f.avg.length)) {
        close();
        open = { rows: made, cells, y: line.y };
        rows.push(...made);
      } else if (open && line.y - open.y < (meat ? 13 : 10.5)) {
        open.cells = open.cells.map((c, i) => (c.endsWith('-') ? c + cells[i] : `${c} ${cells[i]}`.trim()));
        open.y = line.y;
      } else close();
    }
    close();

    function finish(list: AdRow[], cells: string[]) {
      const at = (name: string) => cells[columns.findIndex((c) => c[0] === name)] ?? '';
      if (meat) unit = at('Unit') || unit;
      for (const r of list) {
        if (meat) Object.assign(r, { name: at('Item'), pack: unit, kept: at('Environment'), state: at('Condition') });
        else Object.assign(r, { name: `${cells[0]} ${cells[1]}`.trim(), pack: cells[2] });
      }
    }
  }
  return rows;
}

/** An item's average in the ads: cents for an amount in base units, the lowest and highest, how many ads, and the last day they run. */
export type Advert = [cents: number, amount: number, low: number, high: number, ads: number, until: string];
export type Adverts = Partial<Record<AdRegion, Record<string, Advert>>>;

/** Fewer ads than this say little about a region. */
const ENOUGH = 20;
/** A new report comes every week. Older than this, in days after its last day, it is no longer news. */
export const AD_DAYS = 10;

/** Which lines of the reports are which everyday item. Only what clearly is that item and has an exact size. */
const LINES: { item: string; report: Report; name: RegExp; not?: RegExp; pack?: RegExp; organic?: true }[] = [
  { item: 'eggs', report: 'eggs', name: /^Large White, \d+$/ },
  ...['milk-whole', 'milk-2', 'milk-1'].map((item) => ({ item, report: 'dairy' as const, name: /^Milk\b/, pack: /^Gallon$/ })),
  { item: 'milk-organic', report: 'dairy', name: /^Milk\b/, pack: /^(Half )?Gallon$/, organic: true },
  { item: 'butter', report: 'dairy', name: /^Butter$/, pack: /^1 lb$/ },
  { item: 'cream-cheese', report: 'dairy', name: /^Cream Cheese$/, pack: /^8 oz$/ },
  { item: 'sour-cream', report: 'dairy', name: /^Sour Cream$/ },
  { item: 'yogurt', report: 'dairy', name: /^Yogurt\b/, pack: /^32 oz$/ },
  { item: 'bananas', report: 'produce', name: /^Bananas$/ },
  { item: 'apples', report: 'produce', name: /^Apples\b/, not: /processed/i },
  { item: 'oranges', report: 'produce', name: /^Oranges (Navel|Valencia)$/i },
  { item: 'strawberries', report: 'produce', name: /^Strawberries$/ },
  { item: 'blueberries', report: 'produce', name: /^Blueberries$/ },
  { item: 'grapes', report: 'produce', name: /^Grapes (Red|White|Black) Seedless\b/i },
  { item: 'lemons', report: 'produce', name: /^Lemons$/ },
  { item: 'limes', report: 'produce', name: /^Limes$/ },
  { item: 'avocados', report: 'produce', name: /^Avocados Hass\b/i },
  { item: 'potatoes', report: 'produce', name: /^Potatoes (Russet|Round red|Round white|Yellow)\b/i, pack: /^per lb$|^([3-9]|1\d|20) lb/ },
  { item: 'sweet-potatoes', report: 'produce', name: /^Sweet Potatoes$/ },
  { item: 'onions', report: 'produce', name: /^Onions, Dry Yellow$/i },
  { item: 'garlic', report: 'produce', name: /^Garlic$/ },
  { item: 'tomatoes', report: 'produce', name: /^Tomatoes\b/, not: /cherry|grape|heirloom/i, pack: /^per lb$/ },
  { item: 'carrots', report: 'produce', name: /^Carrots\b/ },
  { item: 'lettuce', report: 'produce', name: /^Lettuce (Iceberg|Green Leaf|Red Leaf|Romaine)$/i },
  { item: 'broccoli', report: 'produce', name: /^Broccoli( Crown cut)?$/i },
  { item: 'peppers', report: 'produce', name: /^Peppers \(Bell Type\)/i },
  { item: 'cucumbers', report: 'produce', name: /^Cucumbers$/ },
  { item: 'mushrooms', report: 'produce', name: /^Mushrooms (White|Cremini)$/i },
  { item: 'juice-apple', report: 'produce', name: /^Apples, Processed Juice$/ },
  { item: 'ground-beef', report: 'beef', name: /^Ground Beef 80-89%/ },
  { item: 'ground-beef-lean', report: 'beef', name: /^Ground Beef 90% or More/ },
  { item: 'chicken-breast', report: 'chicken', name: /^Breast, Boneless\/Skinless, (Regular|Value)$/ },
  { item: 'chicken-thighs', report: 'chicken', name: /^Thighs(, Boneless\/Skinless)?, (Regular|Value)$/ },
  { item: 'chicken-whole', report: 'chicken', name: /^Whole Bagged Fryer$/ },
  { item: 'pork-chops', report: 'pork', name: /^(Assorted|CC Loin|Rib|Sirloin) Chops,/ },
  { item: 'bacon', report: 'pork', name: /^Sliced Bacon,/ },
  { item: 'deli-turkey', report: 'turkey', name: /^Self-Service Deli Tub\/Pouch/ },
];

/** The everyday items that a report covers. */
export const itemsIn = (report: Report) => LINES.filter((l) => l.report === report).map((l) => l.item);

/** How much of the item a line's price is for, in its base units. Null when the report doesn't say exactly. */
export function packAmount(row: AdRow, dim: Dim): number | null {
  const pack = row.pack.toLowerCase();
  if (row.report === 'eggs') return dim === 'ct' ? Number(/, (\d+)$/.exec(row.name)?.[1]) || null : null;
  if (dim === 'ct') {
    if (pack === 'each') return 1;
    return Number(/^(\d+) (?:count|ct)\b/.exec(pack)?.[1]) || null;
  }
  if (dim === 'vol') {
    if (pack === 'gallon') return 128;
    if (pack === 'half gallon') return 64;
    return Number(/^(\d+) oz\b/.exec(pack)?.[1]) || null;
  }
  if (pack === 'per lb') return 16;
  // "6-8 oz" and "1 pint (11-12 oz)" are not a size.
  const m = /^(\d+(?:\.\d+)?) (lbs?|pounds?|oz)\b/.exec(pack);
  return m ? Number(m[1]) * (m[2] === 'oz' ? 1 : 16) : null;
}

/** The average, lowest and highest advertised price of each everyday item, by region and for the country. */
export function averageAds(rows: AdRow[], until: string, about: (item: string) => { dim: Dim; amount: number }): Adverts {
  const out: Adverts = {};
  for (const l of LINES) {
    const { dim, amount } = about(l.item);
    const sums = new Map<AdRegion, { ads: number; total: number; low: number; high: number }>();
    for (const r of rows) {
      if (r.report !== l.report || r.region === 'US' || r.organic !== !!l.organic || !l.name.test(r.name) || l.not?.test(r.name) || (l.pack && !l.pack.test(r.pack))) continue;
      // Ordinary fresh meat, not the kinds raised in a special way. Cage-free is ordinary for eggs: some states require it.
      if (r.kept && r.kept !== 'Conventional' && !(r.report === 'eggs' && r.kept === 'Cage-Free')) continue;
      if (r.state && r.state !== (r.report === 'turkey' ? 'Prepared' : 'Fresh')) continue;
      const size = packAmount(r, dim);
      if (!size) continue;
      const rate = (dollars: number) => (dollars * 100 * amount) / size;
      for (const region of r.region === 'Alaska' || r.region === 'Hawaii' ? [r.region] : [r.region, 'US' as const]) {
        const s = sums.get(region) ?? { ads: 0, total: 0, low: Infinity, high: 0 };
        sums.set(region, { ads: s.ads + r.ads, total: s.total + r.ads * rate(r.avg), low: Math.min(s.low, rate(r.low)), high: Math.max(s.high, rate(r.high)) });
      }
    }
    const tidy = (n: number) => Math.round(n * 10) / 10;
    for (const [region, s] of sums) if (s.ads >= ENOUGH) (out[region] ??= {})[l.item] = [tidy(s.total / s.ads), amount, tidy(s.low), tidy(s.high), s.ads, until];
  }
  return out;
}

/**
 * Each report also has a table for the whole country. Adding up the regions
 * has to give the same, or a column was misread. Returns the share of the
 * country's lines that agree.
 */
export function agreement(rows: AdRow[]): number {
  const key = (r: AdRow) => [r.organic, r.name, r.pack, r.kept, r.state].join('|').replace(/\s/g, '');
  const whole = new Map<string, { ads: number; total: number }[]>();
  const add = (k: string, i: number, r: AdRow) => {
    const s = whole.get(k) ?? [0, 1, 2].map(() => ({ ads: 0, total: 0 }));
    s[i].ads += r.ads;
    s[i].total += r.ads * r.avg;
    whole.set(k, s);
  };
  for (const r of rows) {
    if (r.region === 'US') add(key(r), 0, r);
    else {
      // The dairy report counts Alaska and Hawaii in the country, the produce report doesn't.
      add(key(r), 1, r);
      if (r.region !== 'Alaska' && r.region !== 'Hawaii') add(key(r), 2, r);
    }
  }
  const lines = [...whole.values()].filter((s) => s[0].ads);
  const same = (a: { ads: number; total: number }, b: { ads: number; total: number }) => a.ads === b.ads && Math.abs(a.total - b.total) / a.ads < 0.011;
  return lines.length ? lines.filter((s) => same(s[0], s[1]) || same(s[0], s[2])).length / lines.length : 0;
}
