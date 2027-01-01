// Finds which store a receipt is from: its name has to be among the first rows,
// and the address decides between two of the same chain.

export interface KnownStore {
  id: string;
  name: string;
  street: string;
  city: string;
  zip: string;
}

/** Words that many stores share, so they don't tell which one it is. */
const COMMON = /\b(supercent(er|re)|super ?stores?|neighborhood|marketplace|market|wholesale|warehouse|foods?|food (and|&) drugs?|drugs?|stores?|grocery|groceries|supermarkets?|pharmacy|express|center|inc|the|fresh|club|discount)\b/g;
const plain = (t: string) => t.toLowerCase().replace(/['’`.]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();
const tight = (t: string) => plain(t).replace(/[^a-z0-9]/g, '');

/** What a chain is called on every one of its stores: "Smith's Food & Drug" is "smiths". */
export function chainOf(name: string): string {
  const all = plain(name);
  const own = all.replace(COMMON, ' ').replace(/[^a-z0-9]+/g, '');
  return own.length >= 4 ? own : all.replace(/[^a-z0-9]/g, '');
}

/** Other things a chain prints at the top. */
const ALIAS: [RegExp, string][] = [
  [/wmsupercenter|walmart|savemoneylivebetter|wal\*?mart/, 'walmart'],
  [/costco|^wholesale$/, 'costco'],
  [/samsclub/, 'sams'],
  [/expectmorepayless/, 'target'],
];

/** The same but for one wrong, missing or extra letter. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

function says(text: string, chain: string): boolean {
  if (text.includes(chain)) return true;
  if (chain.length < 6) return false;
  for (let i = 0; i + chain.length - 1 <= text.length; i++) for (const n of [0, 1, -1]) if (nearly(text.slice(i, i + chain.length + n), chain)) return true;
  return false;
}

export interface StoreGuess<T> {
  store: T | null;
  /** False when another store of the same chain could be meant too. */
  sure: boolean;
}

/** `stores` come nearest first. */
export function guessStore<T extends KnownStore>(top: string[], stores: T[]): StoreGuess<T> {
  // Each row by itself, so that the end of one and the start of the next can't make a name.
  const rows = top.map((r) => tight(r).replace(/0/g, 'o')).filter((r) => r.length > 2);
  const aliases = [...new Set(ALIAS.filter(([re]) => rows.some((r) => re.test(r))).map(([, c]) => c))];
  const text = top.map(plain);
  // How many letters of a chain's name are there. The longest wins: "Walmart" says more than "Mart".
  const seen = new Map<string, number>();
  const length = (chain: string) => {
    if (!seen.has(chain)) seen.set(chain, chain.length > 2 && rows.some((r) => says(r, chain.replace(/0/g, 'o'))) ? chain.length : Math.max(0, ...aliases.filter((a) => chain.startsWith(a)).map((a) => a.length)));
    return seen.get(chain)!;
  };
  const longest = Math.max(0, ...stores.map((s) => length(chainOf(s.name))));
  if (!longest) return { store: null, sure: false };
  const same = stores.filter((s) => length(chainOf(s.name)) === longest);

  const points = (s: T) => {
    const street = plain(s.street);
    const number = /^\d+/.exec(street)?.[0];
    const name = street.split(' ').filter((w) => w.length > 2 && !/^(st|ave|rd|blvd|dr|street|avenue|road|near|and|north|south|east|west)$/.test(w) && !/^\d+$/.test(w));
    let n = 0;
    if (number && text.some((t) => new RegExp(`\\b${number}\\b`).test(t) && (!name.length || name.some((w) => t.includes(w)) || / [nsew] /.test(t)))) n += 6;
    else if (number && name.length && text.some((t) => name.some((w) => t.includes(w)))) n += 1;
    if (s.zip && text.some((t) => new RegExp(`\\b${s.zip}\\b`).test(t))) n += 3;
    if (s.city && text.some((t) => t.includes(plain(s.city)))) n += 2;
    return n;
  };
  // "Costco" is more likely to mean a Costco than a Costco Business Center.
  const more = (s: T) => chainOf(s.name).length - longest;
  const ranked = same.map((s) => ({ s, n: points(s) })).sort((a, b) => b.n - a.n || more(a.s) - more(b.s));
  const best = ranked[0]!;
  return { store: best.s, sure: best.n >= 6 || ranked.length === 1 || (best.n > 0 && best.n > ranked[1]!.n) };
}
