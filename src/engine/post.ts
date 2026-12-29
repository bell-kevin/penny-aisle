import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { STAPLE } from './catalog.ts';
import { geohash } from './geo.ts';
import type { Point } from './geo.ts';
import { impossible } from './prices.ts';
import type { Price } from './prices.ts';

/**
 * How a shared price travels: a signed note on public Nostr relays. It holds
 * ids and numbers only, never words, so there is nothing to moderate and
 * nothing about the person. See "How prices are shared" in the README.
 */
export const KIND = 34872;
export const KEEP_DAYS = 180;
/** Work each note has to show (NIP-13): a moment for one phone, a cost for a flood. */
export const WORK_BITS = 14;

export interface Note {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

const STORE_ID = /^[nwr]\d{1,14}$/;
const BARCODE = /^\d{8,14}$/;

const textOf = (n: Omit<Note, 'id' | 'sig'>) => JSON.stringify([0, n.pubkey, n.created_at, n.kind, n.tags, n.content]);
const hashOf = (n: Omit<Note, 'id' | 'sig'>) => sha256(utf8ToBytes(textOf(n)));

export function zeroBits(hash: Uint8Array): number {
  let bits = 0;
  for (const byte of hash) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

/** Only prices for a store on the map, and an everyday item or a barcode, can be shared. */
export const canShare = (p: Price) => STORE_ID.test(p.store) && (STAPLE.has(p.item) || BARCODE.test(p.item.replace(/^upc:/, '')));

export const newKey = () => bytesToHex(schnorr.utils.randomSecretKey());

function sign(note: Omit<Note, 'id' | 'sig'>, key: string): Note {
  const hash = hashOf(note);
  return { ...note, id: bytesToHex(hash), sig: bytesToHex(schnorr.sign(hash, hexToBytes(key))) };
}

/** Writes and signs the note for a price. Breathes between batches of work, so the screen stays smooth. */
export async function writeNote(p: Price, at: Point, key: string, seconds = Math.floor(Date.now() / 1000), bits = WORK_BITS): Promise<Note> {
  const body: Record<string, number | string> = { c: p.cents, a: p.amount, day: p.day };
  if (p.upc) body.u = p.upc;
  if (p.deal) body.k = p.deal === 'sale' ? 1 : 2;
  const base = {
    pubkey: bytesToHex(schnorr.getPublicKey(hexToBytes(key))),
    created_at: seconds,
    kind: KIND,
    content: JSON.stringify(body),
  };
  const tags = [
    ['d', `${p.store}/${p.item}/${p.upc ?? ''}/${p.amount}`],
    ['g', geohash(at)],
    ['expiration', String(seconds + KEEP_DAYS * 86400)],
  ];
  // Only the count changes from try to try, so everything before it is hashed once.
  const attempt = (n: string) => ({ ...base, tags: [...tags, ['nonce', n, String(bits)]] });
  const [before, after] = textOf(attempt('#')).split('#');
  const start = sha256.create().update(utf8ToBytes(before));
  for (let n = 0; ; n++) {
    if (zeroBits(start.clone().update(utf8ToBytes(n + after)).digest()) >= bits) return sign(attempt(String(n)), key);
    if (n % 4000 === 3999) await new Promise((r) => setTimeout(r));
  }
}

/** Asks relays to drop a note: a price that was taken back or corrected. */
export function dropNote(id: string, key: string, seconds = Math.floor(Date.now() / 1000)): Note {
  return sign(
    { pubkey: bytesToHex(schnorr.getPublicKey(hexToBytes(key))), created_at: seconds, kind: 5, tags: [['e', id], ['k', String(KIND)]], content: '' },
    key,
  );
}

const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/**
 * Reads a note from a relay, trusting nothing: the shape, the work, the
 * signature, that the store is a real one in that place, and that the price is
 * possible. Returns null for anything else.
 */
export function readNote(raw: unknown, storeAt: (id: string) => Point | null, normal: (item: string) => number | null, day: number): (Price & { voice: string }) | null {
  const n = raw as Note;
  if (!n || typeof n !== 'object' || n.kind !== KIND || typeof n.content !== 'string' || n.content.length > 200) return null;
  if (typeof n.id !== 'string' || typeof n.pubkey !== 'string' || typeof n.sig !== 'string' || !whole(n.created_at, 1, 2 ** 33)) return null;
  if (!Array.isArray(n.tags) || n.tags.length > 8 || !n.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === 'string' && x.length < 120))) return null;
  const tag = (name: string) => n.tags.find((t) => t[0] === name)?.[1] ?? '';

  const [store, item, upcTag, amountText, ...rest] = tag('d').split('/');
  if (rest.length || !STORE_ID.test(store) || !item) return null;
  if (!STAPLE.has(item) && !/^upc:\d{8,14}$/.test(item)) return null;
  if (upcTag && !BARCODE.test(upcTag)) return null;

  let body: { c?: unknown; a?: unknown; day?: unknown; u?: unknown; k?: unknown };
  try {
    body = JSON.parse(n.content);
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object') return null;
  const { c, a, day: seen, u, k } = body;
  if (!whole(c, 5, 50000) || typeof a !== 'number' || !(a > 0 && a <= 5000) || String(a) !== amountText) return null;
  if ((u ?? '') !== upcTag || !whole(seen, day - 200, day + 1)) return null;

  const at = storeAt(store);
  if (!at || geohash(at) !== tag('g')) return null;
  if (impossible(c / a, normal(item))) return null;

  try {
    const hash = hashOf(n);
    if (bytesToHex(hash) !== n.id || zeroBits(hash) < WORK_BITS) return null;
    if (!schnorr.verify(hexToBytes(n.sig), hash, hexToBytes(n.pubkey))) return null;
  } catch {
    return null;
  }
  const price: Price & { voice: string } = { store, item, cents: c, amount: a, day: Math.min(seen, day), from: 'shopper', voice: n.pubkey };
  if (upcTag) price.upc = upcTag;
  if (k === 1) price.deal = 'sale';
  if (k === 2) price.deal = 'card';
  return price;
}
