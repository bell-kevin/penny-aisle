import { canShare, dropNote, newKey, writeNote } from '../engine/post.ts';
import type { Point } from '../engine/geo.ts';
import { sendToRelays } from './relays.ts';
import { change, saved } from './saved.ts';
import type { MyPrice } from './saved.ts';

const same = (a: MyPrice, b: MyPrice) => a.store === b.store && a.item === b.item && a.upc === b.upc && a.amount === b.amount;

/**
 * Sends waiting prices to other shoppers. Each store and day gets a key of its
 * own, made here and used for nothing else, so nobody can string one person's
 * shopping trips together. Answers with how many made it to at least one relay.
 */
export async function shareWaiting(storeAt: (id: string) => Point | undefined): Promise<{ sent: number; left: number }> {
  const waiting = saved().mine.filter((p) => p.waiting && canShare(p));
  const keys = new Map<string, string>();
  const jobs: { price: MyPrice; key: string; note: Awaited<ReturnType<typeof writeNote>> }[] = [];
  for (const price of waiting) {
    const at = storeAt(price.store);
    if (!at) continue;
    const trip = `${price.store}|${price.day}`;
    const key = keys.get(trip) ?? saved().mine.find((p) => p.sent && p.store === price.store && p.day === price.day)?.sent?.key ?? newKey();
    keys.set(trip, key);
    jobs.push({ price, key, note: await writeNote(price, at, key) });
  }
  if (!jobs.length) return { sent: 0, left: 0 };
  const kept = await sendToRelays(jobs.map((j) => j.note));
  const made = jobs.filter((j) => kept.get(j.note.id));
  change((s) => ({
    mine: s.mine.map((p) => {
      const j = made.find((m) => same(m.price, p) && m.price.day === p.day && m.price.cents === p.cents);
      return j ? { ...p, waiting: undefined, sent: { id: j.note.id, key: j.key } } : p;
    }),
  }));
  return { sent: made.length, left: jobs.length - made.length };
}

/** Saves prices on this phone. A newer price for the same thing at the same store takes the old one's place. */
export function keep(prices: MyPrice[]) {
  change((s) => ({ mine: [...s.mine.filter((old) => !prices.some((p) => same(p, old))), ...prices], lastStore: prices[0]?.store ?? s.lastStore }));
}

/** Deletes one of your prices, here and, if it was shared, from the relays that honor that. */
export function forget(price: MyPrice) {
  change((s) => ({ mine: s.mine.filter((p) => p !== price) }));
  if (price.sent) void sendToRelays([dropNote(price.sent.id, price.sent.key)]);
}
