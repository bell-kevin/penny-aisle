import { canShare, dropNote, newKey, writeNote } from '../engine/post.ts';
import type { Point } from '../engine/geo.ts';
import { sendToRelays } from './relays.ts';
import { change, saved } from './saved.ts';
import type { MyPrice } from './saved.ts';

const same = (a: MyPrice, b: MyPrice) => a.store === b.store && a.item === b.item && a.upc === b.upc && a.amount === b.amount;

/** A price's note carries a time from the last twelve hours, picked at random. */
const BLUR_S = 12 * 3600;

/**
 * Sends waiting prices to other shoppers. Each price gets a key of its own,
 * made here and used for nothing else, and a blurred time, so that nothing in
 * the notes ties the prices of one receipt, or of one person, together.
 * Answers with how many made it to at least one relay.
 */
export async function shareWaiting(storeAt: (id: string) => Point | undefined): Promise<{ sent: number; left: number }> {
  const waiting = saved().mine.filter((p) => p.waiting && canShare(p));
  const now = Math.floor(Date.now() / 1000);
  const jobs: { price: MyPrice; key: string; note: Awaited<ReturnType<typeof writeNote>> }[] = [];
  for (const price of waiting) {
    const at = storeAt(price.store);
    if (!at) continue;
    // A corrected price keeps its key and is stamped with the time it is now, so that it replaces the wrong one.
    const key = price.key ?? newKey();
    jobs.push({ price, key, note: await writeNote(price, at, key, price.key ? now : now - Math.floor(Math.random() * BLUR_S)) });
  }
  if (!jobs.length) return { sent: 0, left: 0 };
  // In no order, since a receipt's own order is a pattern too.
  const kept = await sendToRelays(jobs.map((j) => j.note).sort(() => Math.random() - 0.5));
  const made = jobs.filter((j) => kept.get(j.note.id));
  change((s) => ({
    mine: s.mine.map((p) => {
      const j = made.find((m) => same(m.price, p) && m.price.day === p.day && m.price.cents === p.cents);
      return j ? { ...p, waiting: undefined, key: undefined, sent: { id: j.note.id, key: j.key } } : p;
    }),
  }));
  return { sent: made.length, left: jobs.length - made.length };
}

/** Saves prices on this phone. A newer price for the same thing at the same store takes the old one's place. */
export function keep(prices: MyPrice[]) {
  change((s) => {
    const fresh = prices.map((p) => {
      const wrong = p.waiting && s.mine.find((old) => same(p, old) && old.day === p.day && old.sent);
      return wrong ? { ...p, key: wrong.sent!.key } : p;
    });
    return { mine: [...s.mine.filter((old) => !prices.some((p) => same(p, old))), ...fresh], lastStore: prices[0]?.store ?? s.lastStore };
  });
}

/** Deletes one of your prices, here and, if it was shared, from the relays that honor that. */
export function forget(price: MyPrice) {
  change((s) => ({ mine: s.mine.filter((p) => p !== price) }));
  if (price.sent) void sendToRelays([dropNote(price.sent.id, price.sent.key)]);
}
