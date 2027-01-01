import { STAPLE } from '../engine/catalog.ts';
import type { Staple } from '../engine/catalog.ts';
import type { Normal } from '../engine/cart.ts';
import { nameKey, sizeIn, stapleFor, tidyName } from '../engine/receipt-names.ts';
import type { Bought } from '../engine/receipt.ts';
import type { Meaning, OwnItem } from './saved.ts';

/** What a row of a receipt is taken to be. */
export interface Line {
  /** Tells this row from the others, also after another picture was added. */
  key: string;
  bought: Bought;
  /** An everyday item, or one of the person's own. Empty: it stays under its printed name. */
  item: string;
  /** How much one package holds. Null: nobody knows yet, so the person is asked. */
  amount: number | null;
  /** The person said to leave this one out. */
  out: boolean;
}

/** A barcode as registers print it: without its check digit, and with a zero before or after it. */
export function barcodes(code: string): string[] {
  if (!/^\d{11,13}$/.test(code)) return [];
  const withCheck = (eleven: string) => eleven + ((10 - ([...eleven].reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0) % 10)) % 10);
  if (code.length === 11) return [withCheck(code)];
  if (code.length === 13) return [code];
  return [...new Set([code, withCheck(code.slice(0, 11)), ...(code.startsWith('0') ? [withCheck(code.slice(1))] : [])])];
}

const ONE = /\b(ea|each|1ct|1 ct|single)\b/i;
/** A price this far from the usual is a misread size, or not that item at all. */
const believable = (cents: number, amount: number, normal: number | null, far = 3.5) => normal === null || (cents / amount / normal > 1 / far && cents / amount / normal < far);

function sizeOf(b: Bought, s: Staple, normal: number | null): number | null {
  if (b.weighed) return s.dim === 'wt' ? 16 : null;
  const printed = sizeIn(b.name, s);
  if (printed) return believable(b.cents, printed, normal, 5) ? printed : null;
  // Fruit and vegetables that are sold by the piece: one of them, if it costs like one.
  if (s.dim === 'ct' && s.group === 'Produce' && s.sizes[0] === 1 && (ONE.test(b.name) || b.count > 1 || normal !== null) && believable(b.cents, 1, normal, 2)) return 1;
  // Some things come in one size only.
  if (s.sizes.length === 1 && s.sizes[0] !== 1 && normal !== null && believable(b.cents, s.sizes[0]!, normal, 1.8)) return s.sizes[0]!;
  return null;
}

/** Goes through what was bought and works out what it can. */
export function linesOf(items: Bought[], chain: string, names: Record<string, Meaning>, normal: Normal, goods: Map<string, [name: string, upc: string, item: string, amount: number, ...rest: unknown[]]>): Line[] {
  const seen = new Map<string, number>();
  const out: Line[] = [];
  for (const b of items) {
    const same = `${b.code}|${b.name}|${b.cents}`;
    // Five bags of peas on five rows are one price.
    if (seen.has(same)) continue;
    seen.set(same, 1);
    const line: Line = { key: same, bought: b, item: '', amount: null, out: false };
    out.push(line);
    const said = names[nameKey(chain, b.code, b.name)];
    if (said) {
      if (!said[0]) line.out = true;
      else {
        line.item = said[0];
        line.amount = b.weighed ? (STAPLE.get(said[0])?.dim === 'wt' ? 16 : null) : said[1] || null;
      }
      continue;
    }
    const good = barcodes(b.code).map((c) => goods.get(c) ?? goods.get(`0${c}`)).find(Boolean);
    if (good?.[2] && !b.weighed) {
      line.item = good[2];
      line.amount = good[3];
      continue;
    }
    const s = stapleFor(b.name);
    if (!s) continue;
    // Peppers by the pound can't be compared with peppers by the piece.
    if (b.weighed && s.dim !== 'wt') continue;
    line.item = s.id;
    line.amount = sizeOf(b, s, normal(s.id, true));
  }
  return out;
}

/** The person's own item for a printed name: the one they have already, so that its price gets a history. */
export function ownItem(items: Record<string, OwnItem>, name: string): string | null {
  const want = tidyName(name).toLowerCase();
  return Object.keys(items).find((k) => k.startsWith('own:') && items[k]!.name.toLowerCase() === want) ?? null;
}
