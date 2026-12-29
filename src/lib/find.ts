import type { GoodRow } from '../engine/area.ts';
import { STAPLES } from '../engine/catalog.ts';
import type { OwnItem } from './saved.ts';

const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9%½ ]+/g, ' ').split(' ').filter(Boolean);
/** "eggs" should find "egg", and "tomato" "tomatoes". */
const stem = (w: string) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w);

/** How well a text answers a search: 0 for not at all. Every word typed has to start some word in it. */
export function score(query: string, text: string): number {
  const have = words(text);
  let total = 0;
  for (const q of words(query)) {
    let best = 0;
    have.forEach((h, i) => {
      if (h === q || stem(h) === stem(q)) best = Math.max(best, i === 0 ? 4 : 3);
      else if (h.startsWith(stem(q))) best = Math.max(best, i === 0 ? 2.5 : 2);
    });
    if (!best) return 0;
    total += best;
  }
  return total;
}

const STAPLE_TEXT = STAPLES.map((s) => ({ id: s.id, name: s.name, more: `${s.name} ${s.words ?? ''} ${s.group}` }));

export function findStaples(query: string): string[] {
  return STAPLE_TEXT.map((s, i) => ({ id: s.id, n: score(query, s.name) * 2 || score(query, s.more), i }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.id);
}

export function findGoods(query: string, goods: Map<string, GoodRow>, own: Record<string, OwnItem>, priced: Set<string>, limit = 25): string[] {
  if (query.trim().length < 2) return [];
  const out: { id: string; n: number; long: number }[] = [];
  for (const [id, o] of Object.entries(own)) {
    const n = score(query, o.name);
    if (n) out.push({ id, n: n + 1, long: o.name.length });
  }
  for (const [upc, g] of goods) {
    if (!priced.has(upc) || own[`upc:${upc}`]) continue;
    const n = score(query, g[0]);
    if (n) out.push({ id: `upc:${upc}`, n, long: g[0].length });
  }
  return out.sort((a, b) => b.n - a.n || a.long - b.long).slice(0, limit).map((x) => x.id);
}

/** "eggs 2.97" is an item and its price. A trailing number only counts as a price when it looks like one. */
export function splitPrice(text: string): { text: string; cents: number | null } {
  const m = /^(.*?\S)\s+\$?(\d{0,3}[.,]\d{2}|\$\d{1,3})$/.exec(text.trim());
  if (!m) return { text: text.trim(), cents: null };
  return { text: m[1], cents: Math.round(Number(m[2].replace('$', '').replace(',', '.')) * 100) };
}

/** Reads a typed price. "3.49", "$3.49", "3,49", and "349" as cents once it has three digits. */
export function readPrice(text: string): number | null {
  const t = text.trim().replace(/^\$/, '').replace(',', '.');
  if (/^\d{3,5}$/.test(t)) return Number(t);
  if (!/^\d{0,4}(\.\d{0,2})?$/.test(t) || !/\d/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}
