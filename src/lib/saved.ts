import { useSyncExternalStore } from 'react';
import { STAPLE, STARTER_CARTS } from '../engine/catalog.ts';
import type { Line } from '../engine/cart.ts';
import type { StoreRow } from '../engine/area.ts';
import type { Price } from '../engine/prices.ts';
import type { Dim } from '../engine/units.ts';

/** Everything the app remembers. It lives in this browser and nowhere else. */
export interface Saved {
  place: Place | null;
  radius: number;
  carts: Cart[];
  /** The cart on screen. */
  cart: string;
  mine: MyPrice[];
  /** Stores typed in by hand; never shared. */
  stores: StoreRow[];
  /** Items that aren't on the everyday list: typed in, or scanned. */
  items: Record<string, OwnItem>;
  lastStore: string;
  /** Stores this shopper doesn't want to see. */
  skip: string[];
  /** What this shopper said a name on a receipt means (see nameKey), so it is asked only once. */
  names: Record<string, Meaning>;
}
/** An item and a size. An empty item means "leave this one out". */
export type Meaning = [item: string, amount: number];
export interface Place {
  name: string;
  lat: number;
  lon: number;
}
export interface Cart {
  id: string;
  name: string;
  lines: Line[];
}
export interface MyPrice extends Price {
  /** Set once it was sent to other shoppers: what it takes to take it back. */
  sent?: { id: string; key: string };
  /** Should be shared, but the relays couldn't be reached yet. */
  waiting?: boolean;
  /** The key of the note that this price corrects. */
  key?: string;
}
export interface OwnItem {
  name: string;
  dim: Dim;
  amount: number;
  /** The everyday item a barcode belongs to. */
  item?: string;
}

const KEY = 'penny-aisle';
export const id = () => Math.random().toString(36).slice(2, 9);
const FIRST: Cart = { id: 'first', name: 'My cart', lines: [] };
const EMPTY: Saved = { place: null, radius: 10, carts: [FIRST], cart: FIRST.id, mine: [], stores: [], items: {}, lastStore: '', skip: [], names: {} };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const list = <T>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x && typeof x === 'object' && ok(x)) : []);

export const goodLine = (l: Line) => isStr(l.item) && isNum(l.need) && l.need > 0 && l.need < 100000;

/** Checks what was saved before using it, so a damaged or older copy can't break the app. */
export function restore(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Saved>;
  const carts = list<Cart>(s.carts, (c) => isStr(c.id) && isStr(c.name)).map((c) => ({ id: c.id, name: c.name.slice(0, 40), lines: list<Line>(c.lines, goodLine) }));
  const items = Object.fromEntries(
    Object.entries(s.items ?? {}).filter(([k, v]) => /^(upc|own):/.test(k) && v && isStr(v.name) && isNum(v.amount) && ['wt', 'vol', 'ct'].includes(v.dim)),
  );
  const p = s.place;
  return {
    place: p && isStr(p.name) && isNum(p.lat) && isNum(p.lon) ? { name: p.name, lat: p.lat, lon: p.lon } : null,
    radius: [5, 10, 25].includes(s.radius ?? 0) ? s.radius! : 10,
    carts: carts.length ? carts : [FIRST],
    cart: carts.some((c) => c.id === s.cart) ? s.cart! : (carts[0]?.id ?? FIRST.id),
    mine: list<MyPrice>(s.mine, (m) => isStr(m.store) && isStr(m.item) && isNum(m.cents) && m.cents > 0 && isNum(m.amount) && m.amount > 0 && isNum(m.day)).map((m) => ({ ...m, from: 'me' })),
    stores: Array.isArray(s.stores) ? s.stores.filter((r) => Array.isArray(r) && isStr(r[0]) && isStr(r[1]) && isNum(r[2]) && isNum(r[3])) : [],
    items,
    lastStore: isStr(s.lastStore) ? s.lastStore : '',
    skip: Array.isArray(s.skip) ? s.skip.filter(isStr) : [],
    names: Object.fromEntries(
      Object.entries(s.names && typeof s.names === 'object' ? s.names : {}).filter(([, v]) => Array.isArray(v) && isStr(v[0]) && isNum(v[1]) && v[1] >= 0),
    ),
  };
}

function read(): Saved {
  try {
    return restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return EMPTY;
  }
}

let state = typeof localStorage === 'undefined' ? EMPTY : read();
let writable = true;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export const saved = () => state;
/** False when the browser refuses to keep anything, as some private windows do. */
export const canSave = () => writable;

export function change(edit: (s: Saved) => Partial<Saved>) {
  state = { ...state, ...edit(state) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    writable = true;
  } catch {
    writable = false;
  }
  tell();
}

if (typeof window !== 'undefined') {
  // Two tabs open at once should not overwrite each other's carts.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = read();
    tell();
  });
}

export function useSaved(): Saved {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, saved);
}

export const activeCart = (s: Saved) => s.carts.find((c) => c.id === s.cart) ?? s.carts[0];

export function editCart(edit: (lines: Line[]) => Line[]) {
  change((s) => ({ carts: s.carts.map((c) => (c.id === activeCart(s).id ? { ...c, lines: edit(c.lines) } : c)) }));
}

/** Puts an item in the cart on screen, or changes how much of it is wanted. Zero takes it out. */
export function setNeed(item: string, need: number) {
  editCart((lines) => {
    if (need <= 0) return lines.filter((l) => l.item !== item);
    return lines.some((l) => l.item === item) ? lines.map((l) => (l.item === item ? { ...l, need } : l)) : [...lines, { item, need }];
  });
}

export function addCart(name: string, lines: Line[]) {
  change((s) => {
    const only = s.carts.length === 1 && !s.carts[0].lines.length;
    const cart = { id: id(), name: name.trim().slice(0, 40) || 'New cart', lines };
    return { carts: only ? [cart] : [...s.carts, cart], cart: cart.id };
  });
}

export const starterLines = (n: number): Line[] => STARTER_CARTS[n].items.map(([item, need]) => ({ item, need }));

/** A cart as text for a link. Only everyday items and barcodes travel, so a link can't carry anyone's words but the cart's name. */
export function cartToText(c: Cart): string {
  const lines = c.lines.filter((l) => !l.item.startsWith('own:')).map((l) => `${l.item}*${l.need}`);
  return encodeURIComponent([c.name.replaceAll('~', '-'), ...lines].join('~'));
}

export function cartFromText(text: string): { name: string; lines: Line[] } | null {
  try {
    const [name, ...rest] = decodeURIComponent(text).split('~');
    const lines = rest
      .map((r) => r.split('*'))
      .map(([item, need]) => ({ item, need: Number(need) }))
      .filter((l) => goodLine(l) && (STAPLE.has(l.item) || /^upc:\d{8,14}$/.test(l.item)));
    return lines.length ? { name: name.slice(0, 40), lines: lines.slice(0, 200) } : null;
  } catch {
    return null;
  }
}
