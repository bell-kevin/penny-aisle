import { STAPLES } from './catalog.ts';
import type { Staple } from './catalog.ts';
import { readSize } from './units.ts';
import type { Size } from './units.ts';

/** What Open Food Facts knows about a barcoded product, as far as prices need it. */
export interface Product {
  name: string;
  brand?: string;
  /** As printed on the package, such as "12 oz". */
  quantity?: string;
  amount?: number | null;
  unit?: string | null;
  categories?: string[];
}

const byTag = new Map<string, Staple[]>();
for (const s of STAPLES) for (const t of s.tags?.split(' ') ?? []) byTag.set(t, [...(byTag.get(t) ?? []), s]);

/** The size of a package, from the label text first, then the database's own number, then the name. */
export function productSize(p: Product): Size | null {
  const fromLabel = p.quantity ? readSize(p.quantity) : null;
  if (fromLabel) return fromLabel;
  if (p.amount && p.unit) {
    const s = readSize(`${p.amount} ${p.unit}`);
    if (s) return s;
  }
  return readSize(p.name);
}

/**
 * Which everyday item a barcoded product is, if it plainly is one. When in
 * doubt it is none: a wrong match would show a wrong "cheapest".
 */
export function matchStaple(p: Product, size: Size | null): Staple | null {
  if (!size) return null;
  const text = `${p.brand ?? ''} ${p.name}`;
  const tags = new Set((p.categories ?? []).map((c) => c.replace(/^\w\w:/, '').toLowerCase()));
  const seen = new Set<Staple>();
  for (const t of tags) for (const s of byTag.get(t) ?? []) seen.add(s);
  // Catalog order decides between two that fit, so the plainer item comes first there.
  for (const s of STAPLES) {
    if (!seen.has(s)) continue;
    if (s.yes && !s.yes.test(text)) continue;
    if (s.no?.test(text)) continue;
    if (!fits(s, size)) continue;
    return s;
  }
  return null;
}

/** A size makes sense for an item: the right kind of measure, and not a sample or a truckload. */
export function fits(s: Staple, size: Size): boolean {
  if (toDim(s, size) === null) return false;
  const amount = toDim(s, size)!;
  const small = Math.min(...s.sizes);
  const big = Math.max(...s.sizes);
  return amount >= small * 0.4 && amount <= big * 4;
}

/** Labels mix ounces of weight and fluid ounces freely ("OZ" on a milk carton). For groceries they are close. */
export function toDim(s: Staple, size: Size): number | null {
  if (size.dim === s.dim) return size.amount;
  if ((size.dim === 'wt' && s.dim === 'vol') || (size.dim === 'vol' && s.dim === 'wt')) return size.amount;
  return null;
}
