/**
 * Amounts. Everything is kept in one base unit per kind of measure: weight in
 * ounces, volume in fluid ounces, count in pieces. That is what lets a gallon
 * be compared with a half gallon.
 */
export type Dim = 'wt' | 'vol' | 'ct';

/** What a price is compared by: the unit on a shelf label's left side. */
export type Per = 'lb' | 'oz' | 'gal' | 'qt' | 'floz' | 'dozen' | 'each' | '100';

export const PER: Record<Per, { amount: number; label: string }> = {
  lb: { amount: 16, label: 'lb' },
  oz: { amount: 1, label: 'oz' },
  gal: { amount: 128, label: 'gal' },
  qt: { amount: 32, label: 'qt' },
  floz: { amount: 1, label: 'fl oz' },
  dozen: { amount: 12, label: 'dozen' },
  each: { amount: 1, label: 'each' },
  '100': { amount: 100, label: '100' },
};

const trim = (n: number) => String(Math.round(n * 100) / 100);

/** 128 fl oz as "1 gal", 64 as "½ gal", 80 oz as "5 lb", 20 oz as "20 oz", 12 pieces as "12 ct". */
export function sizeText(amount: number, dim: Dim): string {
  if (dim === 'vol') {
    if (amount === 64) return '½ gal';
    if (amount >= 128 && amount % 64 === 0) return `${trim(amount / 128)} gal`;
    if (amount === 32) return '1 qt';
    if (amount === 16) return '1 pt';
    // Soda and water come in liters; 67.6 fl oz is a 2 liter bottle.
    if (Math.abs(amount - 67.6) < 0.2) return '2 L';
    if (Math.abs(amount - 33.8) < 0.2) return '1 L';
    return `${trim(amount)} fl oz`;
  }
  if (dim === 'wt') {
    if (amount === 8) return '½ lb';
    if (amount >= 16 && amount % 8 === 0 && (amount % 16 === 0 || amount >= 40)) return `${trim(amount / 16)} lb`;
    return `${trim(amount)} oz`;
  }
  return amount === 1 ? '1' : `${trim(amount)} ct`;
}

const UNITS: [RegExp, Dim, number][] = [
  [/^(fl\.?\s*oz|fluid\s*ounces?|fz|floz|oz\s*fl)/i, 'vol', 1],
  [/^(gal|gallons?|gl)\b/i, 'vol', 128],
  [/^(qt|quarts?)\b/i, 'vol', 32],
  [/^(pt|pints?)\b/i, 'vol', 16],
  [/^(ml|millilit(er|re)s?)\b/i, 'vol', 1 / 29.5735],
  [/^(cl)\b/i, 'vol', 10 / 29.5735],
  [/^(l|lit(er|re)s?|ltr)\b/i, 'vol', 33.814],
  [/^(oz|ounces?)\b/i, 'wt', 1],
  [/^(lbs?|pounds?|#)/i, 'wt', 16],
  [/^(kgs?|kilograms?|kilos?)\b/i, 'wt', 35.274],
  [/^(g|gr|grams?)\b/i, 'wt', 1 / 28.3495],
  [/^(dozen|doz|dz)\b/i, 'ct', 12],
  [/^(ct|count|pcs?|pieces?|pk|pack|packs|ea|each|rolls?|bags?|eggs?|sheets?|cans?|bottles?)\b/i, 'ct', 1],
];

export interface Size {
  amount: number;
  dim: Dim;
}

/** Rounds away what turning milliliters or grams into ounces leaves behind (453 g is a pound). */
function tidy(amount: number): number {
  for (const step of [1, 0.5, 0.1]) {
    const near = Math.round(amount / step) * step;
    if (near > 0 && Math.abs(near - amount) / near < 0.0035) return Math.round(near * 10) / 10;
  }
  return Math.round(amount * 100) / 100;
}

/** "1/2", "1 1/2", ".5" and "12.5" as numbers. */
function number(text: string): number {
  const mixed = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text);
  if (mixed) return Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3]);
  return Number(text);
}

const NUM = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+`;
const SIZE = new RegExp(String.raw`(?:(\d+)\s*(?:x|×|pk|pack|ct)\s*[/,]?\s*)?(${NUM})\s*-?\s*([a-z#][a-z.\s]*)`, 'gi');

/**
 * Finds a size in text such as "12 oz", "6 x 12 fl oz", "½ gal" or "1 dozen".
 * Prefers a weight or a volume over a count, because "24 ct 12 oz" compares by ounces.
 */
export function readSize(text: string): Size | null {
  const clean = text
    .replace(/(\d)\s*½/g, '$1 1/2').replace(/½|\bhalf\b/gi, '1/2').replace(/¼/g, '1/4').replace(/¾/g, '3/4')
    .replace(/(\d),(\d{3})\b/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\ba dozen\b/gi, '1 dozen');
  let best: Size | null = null;
  for (const m of clean.matchAll(SIZE)) {
    const unit = UNITS.find(([re]) => re.test(m[3]));
    if (!unit) continue;
    const packs = m[1] ? Number(m[1]) : 1;
    const amount = tidy(number(m[2]) * unit[2] * packs);
    if (!(amount > 0) || amount > 5000) continue;
    if (!best || (best.dim === 'ct' && unit[1] !== 'ct')) best = { amount, dim: unit[1] };
  }
  if (!best && /\bdozen\b/i.test(clean)) best = { amount: 12, dim: 'ct' };
  if (!best && /\bgal(lon)?\b/i.test(clean)) best = { amount: 128, dim: 'vol' };
  return best;
}

export function money(cents: number): string {
  return `$${(Math.round(cents) / 100).toFixed(2)}`;
}

/** Unit prices under a dollar read best in cents, as on a shelf label: "24.9¢". */
export function unitMoney(cents: number): string {
  if (cents >= 99.5) return money(cents);
  const c = cents >= 10 ? Math.round(cents * 10) / 10 : Math.round(cents * 100) / 100;
  return `${c}¢`;
}

/** The size next to a price: a single thing is sold "each". */
export const packText = (amount: number, dim: Dim): string => (dim === 'ct' && amount === 1 ? 'each' : sizeText(amount, dim));
