import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AD_DAYS } from '../engine/adverts.ts';
import type { AdRegion, Adverts } from '../engine/adverts.ts';
import type { AreaFile, GoodRow, Region, StoreRow } from '../engine/area.ts';
import type { Normal } from '../engine/cart.ts';
import { STAPLE } from '../engine/catalog.ts';
import { geohashesNear, miles, tilesNear } from '../engine/geo.ts';
import type { Point } from '../engine/geo.ts';
import { KIND, readNote } from '../engine/post.ts';
import { CURRENT_DAYS, dayOf, newest, today } from '../engine/prices.ts';
import type { Price } from '../engine/prices.ts';
import type { Dim } from '../engine/units.ts';
import { readRelays } from './relays.ts';
import { useSaved } from './saved.ts';

export interface Store {
  id: string;
  name: string;
  lat: number;
  lon: number;
  street: string;
  city: string;
  zip: string;
  /** Miles away. Null for a store typed in without a place. */
  far: number | null;
}

interface Facts {
  about: { built: string; stores: number; openPrices: { inUSA: number; used: number; storesWithPrices: number; byState: Record<string, number> } };
  averages: Record<string, Record<string, [cents: number, amount: number, month: string]>>;
  adverts?: Adverts;
  rough: Record<string, number>;
}

interface Loaded {
  state: 'none' | 'loading' | 'ready' | 'offline';
  /** The place, and the attempt, that this is the answer to. */
  key: string;
  region: Region;
  ads: AdRegion;
  rows: StoreRow[];
  open: Price[];
  goods: Map<string, GoodRow>;
}

const NOTHING: Loaded = { state: 'none', key: '', region: 'US', ads: 'US', rows: [], open: [], goods: new Map() };

async function json<T>(path: string): Promise<T | null> {
  const res = await fetch(`./data/${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as T;
}

let facts: Facts | null = null;
const factListeners = new Set<() => void>();
let asked = false;
export function useFacts(): Facts | null {
  useEffect(() => {
    if (asked) return;
    asked = true;
    json<Facts>('facts.json')
      .then((f) => {
        facts = f;
        factListeners.forEach((l) => l());
      })
      .catch(() => {
        asked = false;
      });
  }, []);
  return useSyncExternalStore((l) => {
    factListeners.add(l);
    return () => factListeners.delete(l);
  }, () => facts);
}

async function load(at: Point, key: string): Promise<Loaded> {
  const files = await Promise.all(tilesNear(at, 25).map((t) => json<AreaFile>(`area/${t}.json`)));
  const out: Loaded = { state: 'ready', key, region: 'US', ads: 'US', rows: [], open: [], goods: new Map() };
  let near = Infinity;
  for (const f of files) {
    if (!f) continue;
    for (const s of f.stores) {
      const d = miles(at, { lat: s[2], lon: s[3] });
      if (d < near) {
        near = d;
        out.region = f.region;
        out.ads = f.ads ?? 'US';
      }
    }
    out.rows.push(...f.stores);
    for (const g of f.goods) if (g[1]) out.goods.set(g[1], g);
    for (const [s, g, cents, day, deal, was] of f.prices) {
      const [label, upc, item, amount] = f.goods[g];
      const p: Price = { store: f.stores[s][0], item: item || `upc:${upc}`, cents, amount, day, from: 'open' };
      if (label) p.label = label;
      if (upc) p.upc = upc;
      if (deal) p.deal = deal === 1 ? 'sale' : 'card';
      if (was) p.was = was;
      out.open.push(p);
    }
  }
  return out;
}

const SHARED = 'penny-aisle-shared';
/** The last prices heard from other shoppers, so they show at once and without a signal. */
function heardBefore(): Price[] {
  try {
    const list = JSON.parse(localStorage.getItem(SHARED) ?? '[]');
    return Array.isArray(list) ? list.filter((p) => p && typeof p.store === 'string' && typeof p.cents === 'number') : [];
  } catch {
    return [];
  }
}

export interface Area {
  state: Loaded['state'];
  /** Stores in reach, nearest first, without the skipped ones. */
  stores: Store[];
  /** Every store the phone knows of around here, nearest first, for recognizing a receipt. */
  known: () => Store[];
  store: (id: string) => Store | undefined;
  prices: Price[];
  region: Region;
  /** The official average for an item here: cents for an amount, and the month it is from. */
  average: (item: string) => { cents: number; amount: number; month: string; where: Region } | null;
  /** What store ads near here ask for an item on average, in cents for an amount, while that is news. */
  advert: (item: string) => { cents: number; amount: number; low: number; high: number; ads: number; until: string; where: AdRegion } | null;
  /** The region those ads are from. */
  adRegion: AdRegion;
  normal: Normal;
  goods: Map<string, GoodRow>;
  /** Everything about an item that is needed to show it. */
  item: (id: string) => ItemInfo;
  now: number;
  reload: () => void;
}

export interface ItemInfo {
  id: string;
  name: string;
  icon: string;
  dim: Dim;
  per: import('../engine/units.ts').Per;
  sizes: number[];
  loose: boolean;
  staple: boolean;
}

export function useArea(): Area {
  const s = useSaved();
  const f = useFacts();
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  const [shared, setShared] = useState<Price[]>(heardBefore);
  const [tries, setTries] = useState(0);
  const now = today();
  const { place, radius } = s;
  const key = place ? `${place.lat},${place.lon},${tries}` : '';

  useEffect(() => {
    if (!place) return;
    let stale = false;
    load(place, key)
      .then((l) => !stale && setLoaded(l))
      .catch(() => !stale && setLoaded((l) => ({ ...l, key, state: 'offline' })));
    return () => {
      stale = true;
    };
  }, [place, key]);

  const rough = f?.rough;
  useEffect(() => {
    if (!place || loaded.state !== 'ready' || !rough) return;
    const at = new Map(loaded.rows.map((r) => [r[0], { lat: r[2], lon: r[3] }]));
    const heard: (Price & { voice: string })[] = [];
    let stale = false;
    let soon: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      soon = undefined;
      if (!stale) setShared(tally(heard));
    };
    const filter = { kinds: [KIND], '#g': geohashesNear(place, 25), since: Math.floor(Date.now() / 1000) - CURRENT_DAYS * 86400, limit: 500 };
    readRelays(filter, (raw) => {
      const p = readNote(raw, (id) => at.get(id) ?? null, (item) => rough[item] ?? null, now);
      if (!p) return;
      heard.push(p);
      soon ??= setTimeout(show, 150);
    }).then(({ reached }) => {
      if (stale || !reached) return;
      const list = tally(heard);
      setShared(list);
      try {
        localStorage.setItem(SHARED, JSON.stringify(list.slice(0, 3000)));
      } catch {
        /* no room: they will be asked for again next time */
      }
    });
    return () => {
      stale = true;
      clearTimeout(soon);
    };
  }, [place, loaded, rough, now]);

  return useMemo(() => {
    const rows = new Map([...loaded.rows, ...s.stores].map((r) => [r[0], r]));
    const all = new Map<string, Store>();
    for (const r of rows.values()) {
      const own = r[0].startsWith('my:');
      all.set(r[0], { id: r[0], name: r[1], lat: r[2], lon: r[3], street: r[4] ?? '', city: r[5] ?? '', zip: r[6] ?? '', far: own || !place ? null : miles(place, { lat: r[2], lon: r[3] }) });
    }
    const mine = new Set(s.mine.map((p) => p.store));
    const skip = new Set(s.skip);
    const inReach = (x: Store) => !skip.has(x.id) && (x.far === null || x.far <= radius || mine.has(x.id));
    const stores = [...all.values()].filter(inReach).sort((a, b) => (a.far ?? -1) - (b.far ?? -1));
    const ok = new Set(stores.map((x) => x.id));
    // Your own shared price comes back from the relays too; it is one price, not two shoppers.
    const sent = new Set(s.mine.map((p) => `${p.store}|${p.item}|${p.amount}|${p.day}|${p.cents}`));
    const others = shared.filter((p) => !sent.has(`${p.store}|${p.item}|${p.amount}|${p.day}|${p.cents}`) || (p.agree ?? 1) > 1);
    // Names don't travel with shared prices. The name comes from the product lists on this phone.
    const named = others.map((p) => {
      const label = p.upc && (loaded.goods.get(p.upc)?.[0] ?? s.items[`upc:${p.upc}`]?.name);
      return label ? { ...p, label } : p;
    });
    const prices = newest([...loaded.open, ...named, ...s.mine].filter((p) => ok.has(p.store)), now);

    const where = (item: string): Region | null => {
      if (f?.averages[loaded.region]?.[item]) return loaded.region;
      return f?.averages.US?.[item] ? 'US' : null;
    };
    const average: Area['average'] = (item) => {
      const w = where(item);
      if (!w) return null;
      const [cents, amount, month] = f!.averages[w][item];
      return { cents, amount, month, where: w };
    };
    const advert: Area['advert'] = (item) => {
      for (const where of [loaded.ads, 'US' as const]) {
        const ad = f?.adverts?.[where]?.[item];
        if (!ad || now > dayOf(ad[5]) + AD_DAYS) continue;
        const [cents, amount, low, high, ads, until] = ad;
        return { cents, amount, low, high, ads, until, where };
      }
      return null;
    };
    const normal: Normal = (item, check) => {
      const a = average(item);
      return a ? a.cents / a.amount : check ? (f?.rough[item] ?? null) : null;
    };
    const item = (id: string): ItemInfo => {
      const st = STAPLE.get(id);
      if (st) return { id, name: st.name, icon: st.icon, dim: st.dim, per: st.per, sizes: st.sizes, loose: !!st.loose, staple: true };
      const good = loaded.goods.get(id.replace(/^upc:/, ''));
      const own = s.items[id];
      const [name, dim, amount, of] = good ? [good[0], good[4], good[3], good[2]] : own ? [own.name, own.dim, own.amount, own.item ?? ''] : [id.replace(/^upc:/, 'Barcode '), 'ct' as Dim, 1, ''];
      return { id, name, icon: STAPLE.get(of)?.icon ?? 'label', dim, per: STAPLE.get(of)?.per ?? (dim === 'wt' ? 'oz' : dim === 'vol' ? 'floz' : 'each'), sizes: [amount], loose: false, staple: false };
    };
    return { state: !place ? 'none' : loaded.key === key ? loaded.state : 'loading', stores, known: () => [...all.values()].sort((a, b) => (a.far ?? -1) - (b.far ?? -1)), store: (id) => all.get(id), prices, region: loaded.region, average, advert, adRegion: loaded.ads, normal, goods: loaded.goods, item, now, reload: () => setTries((n) => n + 1) };
  }, [loaded, s, shared, f, place, radius, now, key]);
}

/** Counts how many different shoppers reported the same price on about the same days. */
export function tally(heard: (Price & { voice: string })[]): Price[] {
  const groups = new Map<string, { price: Price; voices: Set<string> }>();
  for (const { voice, ...p } of heard) {
    const key = `${p.store}|${p.item}|${p.upc ?? ''}|${p.amount}|${p.cents}`;
    const g = groups.get(key);
    if (!g) groups.set(key, { price: p, voices: new Set([voice]) });
    else {
      g.voices.add(voice);
      if (p.day > g.price.day) g.price = p;
    }
  }
  return [...groups.values()].map(({ price, voices }) => ({ ...price, agree: voices.size }));
}
