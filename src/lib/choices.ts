import { STAPLE } from '../engine/catalog.ts';
import type { ItemInfo, Store } from './area.ts';

/** Loose food is priced by the pound, so that comes first when typing what a shelf says. */
export const sizesOf = (info: ItemInfo) => (info.loose ? [16, ...info.sizes.filter((a) => a !== 16)] : info.sizes);

/** Nearest first, except that dollar stores count as three miles farther: most people buy their groceries elsewhere. */
export const likely = (stores: Store[]) => {
  const rank = (x: Store) => (x.far ?? -1) + (/^(dollar |family dollar)/i.test(x.name) ? 3 : 0);
  return [...stores].sort((a, b) => rank(a) - rank(b));
};

/** Warehouse stores sell what nobody else does by the double gallon. */
const CLUB = /costco|sam'?s club|bj'?s/i;
const CLUB_SIZES: Record<string, number[]> = { 'milk-whole': [256], 'milk-2': [256], 'milk-1': [256], 'milk-organic': [192], bacon: [64], lettuce: [6], peppers: [6], avocados: [5], coffee: [48], blueberries: [32], mozzarella: [80], 'bread-white': [48], 'bread-wheat': [54] };

/**
 * The sizes to offer for something bought at a price, the most believable
 * first: the one that brings it closest to what the item usually costs.
 */
export function sizesFor(info: ItemInfo, cents: number, normal: number | null, store: string): number[] {
  const extra = CLUB.test(store) ? (CLUB_SIZES[info.id] ?? []) : [];
  const all = [...new Set([...(STAPLE.get(info.id)?.sizes ?? info.sizes), ...(info.loose ? [16] : []), ...extra])];
  if (!normal || !cents) return all.slice(0, 6);
  const off = (a: number) => Math.abs(Math.log(cents / a / normal));
  return all.sort((a, b) => off(a) - off(b)).slice(0, 5);
}
