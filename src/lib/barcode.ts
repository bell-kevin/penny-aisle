import type { OwnItem } from './saved.ts';
import { matchStaple, productSize, toDim } from '../engine/match.ts';

/** Asks Open Food Facts what a barcode is. Null when it doesn't know, or can't be reached. */
export async function lookUp(upc: string): Promise<OwnItem | null> {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${upc}.json?fields=product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags`, { signal: AbortSignal.timeout(8000) });
    const body = (await res.json()) as { status?: number; product?: { product_name?: string; brands?: string; quantity?: string; product_quantity?: number; product_quantity_unit?: string; categories_tags?: string[] } };
    const p = body.product;
    if (body.status !== 1 || !p?.product_name) return null;
    const brand = (p.brands ?? '').split(',')[0].trim();
    const about = { name: p.product_name, brand: p.brands, quantity: p.quantity, amount: Number(p.product_quantity) || null, unit: p.product_quantity_unit, categories: p.categories_tags };
    const size = productSize(about);
    const s = matchStaple(about, size);
    const name = brand && !p.product_name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${p.product_name}` : p.product_name;
    return { name: name.slice(0, 70), dim: s?.dim ?? size?.dim ?? 'ct', amount: s ? toDim(s, size!)! : (size?.amount ?? 1), ...(s ? { item: s.id } : {}) };
  } catch {
    return null;
  }
}

/** The last digit of a barcode is worked out from the others, so a misread one can be caught. */
export function goodCode(code: string): boolean {
  if (!/^\d{8,14}$/.test(code)) return false;
  const digits = [...code].map(Number).reverse();
  const sum = digits.slice(1).reduce((n, d, i) => n + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === digits[0];
}

/** Open Food Facts stores US barcodes with 13 digits, a zero in front of the 12 on the package. */
export const fullCode = (code: string) => (code.length === 12 ? `0${code}` : code);
