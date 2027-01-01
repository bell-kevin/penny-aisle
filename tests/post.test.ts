import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KIND, canShare, dropNote, newKey, readNote, writeNote, zeroBits } from '../src/engine/post.ts';
import type { Note } from '../src/engine/post.ts';
import type { Price } from '../src/engine/prices.ts';
import { tally } from '../src/lib/area.ts';
import { readRelays, sendToRelays } from '../src/lib/relays.ts';
import type { Connect } from '../src/lib/relays.ts';

const DAY = 20800;
const AT = { lat: 40.0, lon: -100.0 };
const price: Price = { store: 'w123', item: 'eggs', cents: 297, amount: 12, day: DAY, from: 'me' };
const at = (id: string) => (id === 'w123' ? AT : null);
const normal = () => 25;
const key = newKey();
const note = await writeNote(price, AT, key, 1_800_000_000);
const again = (edit: (n: Note) => void) => {
  const n = structuredClone(note);
  edit(n);
  return n;
};

test('a shared price arrives as it was sent, with nothing about the sender', async () => {
  const got = readNote(note, at, normal, DAY);
  assert.ok(got);
  const { voice, ...p } = got;
  assert.deepEqual(p, { ...price, from: 'shopper' });
  assert.equal(voice, note.pubkey);
  assert.deepEqual(note.tags.map((t) => t[0]), ['d', 'g', 'expiration', 'nonce']);
  assert.deepEqual(Object.keys(JSON.parse(note.content)), ['c', 'a', 'day']);

  const exact = await writeNote({ ...price, upc: '0861745000010', deal: 'sale' }, AT, key);
  const back = readNote(exact, at, normal, DAY);
  assert.deepEqual([back?.upc, back?.deal], ['0861745000010', 'sale']);
});

test('changed, forged, misplaced or silly notes are ignored', async () => {
  const bad: [string, unknown][] = [
    ['nothing', null], ['a string', 'x'], ['another kind', again((n) => (n.kind = 1))],
    ['a changed price', again((n) => (n.content = n.content.replace('297', '199')))],
    ['a changed signature', again((n) => (n.sig = 'ab'.repeat(64)))],
    ['words instead of numbers', again((n) => (n.content = '{"c":"<b>hi</b>","a":12,"day":20800}'))],
    ['broken text', again((n) => (n.content = '{'))],
    ['a list', again((n) => (n.content = '[]'))],
    ['tags that are not tags', again((n) => (n.tags = [1, 2] as never))],
  ];
  for (const [what, n] of bad) assert.equal(readNote(n, at, normal, DAY), null, what);
  assert.equal(readNote(note, () => null, normal, DAY), null, 'a store that does not exist');
  assert.equal(readNote(note, () => ({ lat: 30, lon: -90 }), normal, DAY), null, 'a store that is somewhere else');
  assert.equal(readNote(note, at, () => 300, DAY), null, 'an impossible price');
  assert.equal(readNote(note, at, normal, DAY - 5), null, 'a price from the future');
  assert.equal(readNote(note, at, normal, DAY + 300), null, 'a price from long ago');
  const lazy = await writeNote(price, AT, key, 1_800_000_000, 1);
  assert.equal(zeroBits(Uint8Array.from(Buffer.from(lazy.id, 'hex'))) >= 16 || readNote(lazy, at, normal, DAY) === null, true, 'a note without the work');
  const unknown = await writeNote({ ...price, item: 'free text here' }, AT, key);
  assert.equal(readNote(unknown, at, normal, DAY), null, 'an item that is not on the list');
});

test('typed-in stores and items are never shared', () => {
  assert.equal(canShare(price), true);
  assert.equal(canShare({ ...price, store: 'my:abc' }), false);
  assert.equal(canShare({ ...price, item: 'own:abc' }), false);
  assert.equal(canShare({ ...price, item: 'upc:0861745000010' }), true);
});

test('counts different shoppers, not repeats', () => {
  const p = { ...price, from: 'shopper' as const };
  const list = tally([{ ...p, voice: 'a' }, { ...p, voice: 'a' }, { ...p, voice: 'b', day: DAY + 1 }, { ...p, cents: 310, voice: 'c' }]);
  assert.deepEqual(list.map((x) => [x.cents, x.agree, x.day]), [[297, 2, DAY + 1], [310, 1, DAY]]);
});

/** A relay that lives in memory: enough of the protocol to send, ask, replace and delete. */
function relay({ refuse = false, dead = false } = {}) {
  const kept: Note[] = [];
  const open: Connect = () => {
    const socket: ReturnType<Connect> = {
      onopen: null, onmessage: null, onerror: null, onclose: null,
      close: () => {},
      send: (text) => {
        const [type, a, b] = JSON.parse(String(text));
        const say = (m: unknown) => queueMicrotask(() => socket.onmessage?.({ data: JSON.stringify(m) } as MessageEvent));
        if (type === 'EVENT') {
          if (refuse) return say(['OK', a.id, false, 'blocked: not today']);
          if (a.kind === 5) for (const t of a.tags) if (t[0] === 'e') kept.splice(0, kept.length, ...kept.filter((n) => n.id !== t[1] || n.pubkey !== a.pubkey));
          const d = (n: Note) => n.tags.find((t) => t[0] === 'd')?.[1];
          if (a.kind === KIND) kept.splice(0, kept.length, ...kept.filter((n) => n.pubkey !== a.pubkey || d(n) !== d(a)), a);
          say(['OK', a.id, true, '']);
        } else {
          for (const n of kept) if (b.kinds.includes(n.kind) && n.tags.some((t) => t[0] === 'g' && b['#g'].includes(t[1]))) say(['EVENT', a, n]);
          say(['EOSE', a]);
        }
      },
    };
    if (dead) setTimeout(() => socket.onerror?.({} as Event), 1);
    else setTimeout(() => socket.onopen?.({} as Event), 1);
    return socket;
  };
  return { kept, open };
}

test('sends to every relay and reads each price once, whatever some relays do', async () => {
  const good = relay();
  const second = relay();
  const world: Record<string, ReturnType<typeof relay>> = { a: good, b: second, c: relay({ refuse: true }), d: relay({ dead: true }) };
  const open: Connect = (url) => world[url].open(url);
  const relays = Object.keys(world);
  const kept = await sendToRelays([note], { relays, open, patience: 300 });
  assert.equal(kept.get(note.id), 2);
  const geo = note.tags.find((t) => t[0] === 'g')![1];
  const seen: unknown[] = [];
  const { reached } = await readRelays({ kinds: [KIND], '#g': [geo] }, (n) => seen.push(n), { relays, open, patience: 300 });
  assert.equal(reached, 3);
  assert.equal(seen.length, 1);
  assert.ok(readNote(seen[0], at, normal, DAY));

  // A corrected price replaces the first one, and taking it back removes it.
  const fixed = await writeNote({ ...price, cents: 279 }, AT, key);
  await sendToRelays([fixed], { relays: ['a'], open, patience: 300 });
  assert.deepEqual(good.kept.map((n) => n.id), [fixed.id]);
  await sendToRelays([dropNote(fixed.id, key)], { relays: ['a'], open, patience: 300 });
  assert.equal(good.kept.length, 0);
});

test('the prices of one receipt go out with nothing that ties them together', async () => {
  const { change, saved } = await import('../src/lib/saved.ts');
  const { keep, shareWaiting } = await import('../src/lib/share.ts');
  const sent = new Map<string, Note>();
  // A relay of our own. Nothing here reaches a real one.
  const real = globalThis.WebSocket;
  globalThis.WebSocket = class {
    onopen?: () => void;
    onmessage?: (e: { data: string }) => void;
    constructor() {
      setTimeout(() => this.onopen?.());
    }
    send(text: string) {
      const [what, n] = JSON.parse(text);
      if (what !== 'EVENT') return;
      sent.set(n.id, n);
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(['OK', n.id, true, '']) }));
    }
    close() {}
  } as never;
  try {
    const items = ['eggs', 'butter', 'rice', 'bananas'];
    const receipt = items.map((item) => ({ store: 'w123', item, cents: 297, amount: 16, day: DAY, from: 'me' as const, label: 'PRINTED NAME', waiting: true }));
    keep([...receipt, { store: 'w123', item: 'own:abc', cents: 999, amount: 1, day: DAY, from: 'me' }]);
    assert.deepEqual(await shareWaiting(() => AT), { sent: 4, left: 0 });
    const notes = [...sent.values()];
    const now = Date.now() / 1000;
    assert.equal(notes.length, 4);
    assert.equal(new Set(notes.map((n) => n.pubkey)).size, 4, 'a key for each');
    assert.ok(new Set(notes.map((n) => n.created_at)).size > 1, 'not all at one time');
    assert.ok(notes.every((n) => n.created_at <= now && n.created_at > now - 13 * 3600));
    assert.ok(!/PRINTED|own:|999/.test(JSON.stringify(notes.map((n) => [n.tags, n.content]))), 'nothing else of the receipt');

    // A correction replaces the wrong price, so it has to come from the same key, and later.
    sent.clear();
    keep([{ ...receipt[0]!, cents: 279 }]);
    await shareWaiting(() => AT);
    const [fixed] = [...sent.values()];
    const wrong = notes.find((n) => n.tags[0]![1]!.includes('/eggs/'))!;
    assert.equal(fixed!.pubkey, wrong.pubkey);
    assert.ok(fixed!.created_at >= wrong.created_at);
    assert.equal(saved().mine.filter((p) => p.item === 'eggs').length, 1);
  } finally {
    globalThis.WebSocket = real;
    change(() => ({ mine: [] }));
  }
});
