import { STAPLE } from './catalog.ts';
import type { Dim } from './units.ts';

export interface Price {
  /** OpenStreetMap id of the store, such as "w149682335", or "my:..." for one added by hand. */
  store: string;
  /** An everyday item's id, or "upc:" and a barcode for one exact product. */
  item: string;
  cents: number;
  /** How much that buys, in base units (see units.ts). */
  amount: number;
  /** The day it was seen, as days since 1970. */
  day: number;
  from: 'me' | 'shopper' | 'open';
  /** Brand and product name, when known. */
  label?: string;
  upc?: string;
  deal?: 'sale' | 'card';
  /** The regular price, when it was on sale. */
  was?: number;
  /** How many shoppers reported the same price. */
  agree?: number;
}

/** After this many days a price no longer counts as current, only as a guess. */
export const CURRENT_DAYS = 90;
/** Sales end. After two weeks the regular price is what counts. */
export const SALE_DAYS = 14;
/** Older than this is not shown at all. */
export const MAX_DAYS = 365;

export const today = (now = new Date()) =>
  Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);

export const dayOf = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86400000);

export function ageText(day: number, now: number): string {
  const d = Math.max(0, now - day);
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30.4)} months ago`;
}

/** What a stored price is worth today: as it is, at its regular price, or nothing. */
export function asOf(p: Price, now: number): Price | null {
  const age = now - p.day;
  if (age > MAX_DAYS || age < -1) return null;
  if (p.deal && age > SALE_DAYS) return p.was ? { ...p, cents: p.was, deal: undefined, was: undefined } : null;
  return p;
}

export const isCurrent = (p: Price, now: number) => now - p.day <= CURRENT_DAYS;

/** Cents per base unit. */
export const rate = (p: Price) => p.cents / p.amount;

export const dimOf = (item: string, fallback: Dim = 'wt'): Dim => STAPLE.get(item)?.dim ?? fallback;

/**
 * Keeps one price per product and size at each store: the newest. On the same
 * day your own price wins, and shoppers who saw the same price count together.
 */
export function newest(prices: Price[], now: number): Price[] {
  const out = new Map<string, Price>();
  for (const raw of prices) {
    const p = asOf(raw, now);
    if (!p) continue;
    const key = `${p.store}|${p.item}|${p.upc ?? ''}|${p.amount}`;
    const had = out.get(key);
    if (!had) {
      out.set(key, p);
      continue;
    }
    const same = had.cents === p.cents;
    const first = rank(p) > rank(had) ? p : had;
    out.set(key, same ? { ...first, agree: (had.agree ?? 1) + (p.agree ?? 1) } : first);
  }
  return [...out.values()];
}

const SOURCE = { open: 0, shopper: 1, me: 2 };
const rank = (p: Price) => p.day * 10 + SOURCE[p.from];

/**
 * A single stranger's price that is far below normal is shown, but it can't be
 * called the cheapest until someone else reports the same.
 */
export function looksOff(p: Price, normal: number | null): boolean {
  return p.from === 'shopper' && (p.agree ?? 1) < 2 && normal !== null && rate(p) < normal * 0.5;
}

/** No real price is this far from normal: a typing slip, or a joke. */
export function impossible(ratePerUnit: number, normal: number | null): boolean {
  return normal !== null && (ratePerUnit < normal * 0.15 || ratePerUnit > normal * 10);
}

export interface Buy {
  price: Price;
  /** How many packages, or null when it's weighed at the register. */
  packs: number | null;
  /** What you'd pay for at least the amount you want. */
  cents: number;
}

/** What it costs to go home with at least `need`, at this price. */
export function buy(p: Price, need: number): Buy {
  const loose = !p.upc && STAPLE.get(p.item)?.loose && p.amount === 16;
  if (loose) return { price: p, packs: null, cents: Math.round((p.cents * need) / p.amount) };
  // A hair of tolerance: 63.9 fl oz is a half gallon.
  const packs = Math.max(1, Math.ceil(need / p.amount - 0.03));
  return { price: p, packs, cents: packs * p.cents };
}

/** The least you can pay for `need` among these prices. Between equals, the one that gives you more. */
export function cheapestBuy(prices: Price[], need: number): Buy | null {
  let best: Buy | null = null;
  for (const p of prices) {
    const b = buy(p, need);
    if (!best || b.cents < best.cents || (b.cents === best.cents && (b.packs ?? 1) * p.amount > (best.packs ?? 1) * best.price.amount)) best = b;
  }
  return best;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
