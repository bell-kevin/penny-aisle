import { buy, cheapestBuy, isCurrent, looksOff, median } from './prices.ts';
import type { Buy, Price } from './prices.ts';

export interface Line {
  item: string;
  /** How much is wanted, in base units. */
  need: number;
}

export interface StoreLine {
  line: Line;
  /**
   * real: a current price from this store. guess: an old price from here, what
   * nearby stores charge, or the official average. missing: nothing to go by.
   */
  state: 'real' | 'guess' | 'missing';
  why?: 'old' | 'nearby' | 'average';
  cents: number;
  buy?: Buy;
}

export interface StoreCart {
  store: string;
  lines: StoreLine[];
  /** Real prices and guesses together, in cents. */
  total: number;
  real: number;
  guesses: number;
  missing: number;
  /** It has a real price for everything that any store here has a real price for. */
  full: boolean;
}

export interface Comparison {
  /** Full stores first, cheapest on top; then the rest, those with the most real prices first. */
  stores: StoreCart[];
  /** Lines that no store has a current price for. They are left out of every total. */
  unknown: Line[];
  /** The store that really is the cheapest. Null whenever that can't be told. */
  winner: StoreCart | null;
  /** What the winner saves against the most expensive store with every price. */
  saves: number;
  /** Shopping at two stores, when that beats one. */
  split: Split | null;
}

export interface Split {
  stores: [string, string];
  lines: { line: Line; store: string; buy: Buy }[];
  total: number;
  /** Against the winner; null when no single store has every price. */
  saves: number | null;
}

/**
 * Cents per base unit that count as normal for an item here, or null. With
 * `check` it may be a rougher figure, good enough to catch a typing slip.
 */
export type Normal = (item: string, check?: boolean) => number | null;

export function compareCart(lines: Line[], prices: Price[], now: number, normal: Normal): Comparison {
  const byItem = new Map<string, Map<string, Price[]>>(lines.map((l) => [l.item, new Map()]));
  const stores = new Set<string>();
  for (const p of prices) {
    for (const item of new Set([p.item, `upc:${p.upc}`])) {
      const at = byItem.get(item);
      if (!at) continue;
      const list = at.get(p.store);
      if (list) list.push(p);
      else at.set(p.store, [p]);
      stores.add(p.store);
    }
  }

  const real = (item: string, store: string) =>
    (byItem.get(item)?.get(store) ?? []).filter((p) => isCurrent(p, now) && !looksOff(p, normal(item, true)));

  const known = lines.filter((l) => [...stores].some((s) => real(l.item, s).length));
  const unknown = lines.filter((l) => !known.includes(l));

  const nearby = new Map<Line, number | null>();
  for (const l of known) {
    const costs = [...stores].map((s) => cheapestBuy(real(l.item, s), l.need)?.cents).filter((c): c is number => c !== undefined);
    // One other store's price is that store's price, not a guess at this one's.
    nearby.set(l, costs.length >= 2 ? Math.round(median(costs)!) : null);
  }

  const carts: StoreCart[] = [];
  for (const store of stores) {
    const out: StoreLine[] = known.map((line) => {
      const now_ = cheapestBuy(real(line.item, store), line.need);
      if (now_) return { line, state: 'real', cents: now_.cents, buy: now_ };
      const old = cheapestBuy((byItem.get(line.item)?.get(store) ?? []).filter((p) => !isCurrent(p, now)), line.need);
      if (old) return { line, state: 'guess', why: 'old', cents: old.cents, buy: old };
      const near = nearby.get(line);
      if (near) return { line, state: 'guess', why: 'nearby', cents: near };
      const usual = normal(line.item);
      if (usual) return { line, state: 'guess', why: 'average', cents: Math.round(usual * line.need) };
      return { line, state: 'missing', cents: 0 };
    });
    const count = (s: StoreLine['state']) => out.filter((l) => l.state === s).length;
    if (!count('real')) continue;
    carts.push({
      store,
      lines: out,
      total: out.reduce((sum, l) => sum + l.cents, 0),
      real: count('real'),
      guesses: count('guess'),
      missing: count('missing'),
      full: count('real') === known.length,
    });
  }
  carts.sort((a, b) => Number(b.full) - Number(a.full) || (a.full ? a.total - b.total : b.real - a.real || a.total - b.total));

  const full = carts.filter((c) => c.full);
  // With only one full store there is nothing to have beaten.
  const winner = full.length > 1 ? full[0] : null;
  return {
    stores: carts,
    unknown,
    winner,
    saves: winner ? full[full.length - 1].total - winner.total : 0,
    split: bestSplit(known, carts, full[0] ?? null, (line, store) => cheapestBuy(real(line.item, store), line.need)),
  };
}

function bestSplit(lines: Line[], carts: StoreCart[], one: StoreCart | null, cost: (l: Line, store: string) => Buy | null): Split | null {
  if (lines.length < 2) return null;
  // The stores with the most real prices are the only ones worth pairing.
  const top = [...carts].sort((a, b) => b.real - a.real || a.total - b.total).slice(0, 14);
  const costs = new Map(top.map((c) => [c.store, lines.map((l) => cost(l, c.store))]));
  let best: Split | null = null;
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      const a = costs.get(top[i].store)!;
      const b = costs.get(top[j].store)!;
      const picks: Split['lines'] = [];
      let total = 0;
      for (let k = 0; k < lines.length; k++) {
        const x = a[k];
        const y = b[k];
        if (!x && !y) break;
        const atA = x && (!y || x.cents <= y.cents);
        const pick = atA ? x : y!;
        picks.push({ line: lines[k], store: atA ? top[i].store : top[j].store, buy: pick });
        total += pick.cents;
      }
      if (picks.length < lines.length || new Set(picks.map((p) => p.store)).size < 2) continue;
      if (!best || total < best.total) best = { stores: [top[i].store, top[j].store], lines: picks, total, saves: one ? one.total - total : null };
    }
  }
  if (!best) return null;
  // A second stop has to be worth the trip.
  if (best.saves !== null && (best.saves < 200 || best.saves < one!.total * 0.03)) return null;
  return best;
}

/** A barcoded price counts for that exact product and for the everyday item it is one of. */
export const isFor = (p: Price, item: string) => p.item === item || (p.upc !== undefined && `upc:${p.upc}` === item);

export interface Offer {
  store: string;
  price: Price;
  buy: Buy;
  current: boolean;
  /** A lone stranger's price far below normal. */
  off: boolean;
}

/** One item: each store's best value for it, lowest unit price first, current prices ahead of old ones. */
export function compareItem(item: string, need: number, prices: Price[], now: number, normal: Normal): Offer[] {
  const best = new Map<string, Offer>();
  for (const p of prices) {
    if (!isFor(p, item)) continue;
    const offer: Offer = { store: p.store, price: p, buy: buy(p, need), current: isCurrent(p, now), off: looksOff(p, normal(item, true)) };
    const had = best.get(p.store);
    if (!had || order(offer, had) < 0) best.set(p.store, offer);
  }
  return [...best.values()].sort(order);
}

const order = (a: Offer, b: Offer) =>
  Number(b.current && !b.off) - Number(a.current && !a.off) || a.price.cents / a.price.amount - b.price.cents / b.price.amount || b.price.day - a.price.day;
