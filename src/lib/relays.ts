import type { Note } from '../engine/post.ts';

/**
 * Public Nostr relays that take notes from anyone, for free. Every price goes
 * to all of them and is read from all of them, so losing one or two is fine.
 */
export const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://relay.ditto.pub', 'wss://nostr.bitcoiner.social', 'wss://relay.damus.io', 'wss://offchain.pub'];

type Socket = Pick<WebSocket, 'send' | 'close'> & {
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: Event) => void) | null;
  onclose: ((e: CloseEvent) => void) | null;
};
export type Connect = (url: string) => Socket;
const connect: Connect = (url) => new WebSocket(url);

function parse(data: unknown): unknown[] | null {
  try {
    const m = JSON.parse(String(data));
    return Array.isArray(m) ? m : null;
  } catch {
    return null;
  }
}

/** Collects every note that matches, from all relays at once. Answers when they have all finished or time is up. */
export function readRelays(filter: object, onNote: (note: unknown) => void, { relays = RELAYS, patience = 6000, open = connect } = {}): Promise<{ reached: number }> {
  const seen = new Set<string>();
  let reached = 0;
  const one = (url: string) =>
    new Promise<void>((resolve) => {
      let socket: Socket;
      const done = () => {
        clearTimeout(timer);
        resolve();
        try {
          socket?.close();
        } catch {
          /* it is closed already */
        }
      };
      const timer = setTimeout(done, patience);
      try {
        socket = open(url);
      } catch {
        done();
        return;
      }
      socket.onopen = () => socket.send(JSON.stringify(['REQ', 'prices', filter]));
      socket.onerror = done;
      socket.onclose = done;
      socket.onmessage = (e) => {
        const m = parse(e.data);
        if (m?.[0] === 'EVENT') {
          const id = (m[2] as { id?: unknown } | null)?.id;
          if (typeof id !== 'string' || seen.has(id)) return;
          seen.add(id);
          onNote(m[2]);
        } else if (m?.[0] === 'EOSE') {
          reached++;
          done();
        } else if (m?.[0] === 'CLOSED') {
          done();
        }
      };
    });
  return Promise.all(relays.map(one)).then(() => ({ reached }));
}

/** Sends notes to every relay. Answers with how many relays kept each note. */
export async function sendToRelays(notes: Note[], { relays = RELAYS, patience = 8000, open = connect } = {}): Promise<Map<string, number>> {
  const kept = new Map(notes.map((n) => [n.id, 0]));
  const one = (url: string) =>
    new Promise<void>((resolve) => {
      const waiting = new Set(notes.map((n) => n.id));
      let socket: Socket;
      const done = () => {
        clearTimeout(timer);
        resolve();
        try {
          socket?.close();
        } catch {
          /* it is closed already */
        }
      };
      const timer = setTimeout(done, patience);
      try {
        socket = open(url);
      } catch {
        done();
        return;
      }
      socket.onopen = () => notes.forEach((n) => socket.send(JSON.stringify(['EVENT', n])));
      socket.onerror = done;
      socket.onclose = done;
      socket.onmessage = (e) => {
        const m = parse(e.data);
        if (m?.[0] !== 'OK' || typeof m[1] !== 'string' || !waiting.delete(m[1])) return;
        if (m[2] === true || String(m[3]).startsWith('duplicate')) kept.set(m[1], (kept.get(m[1]) ?? 0) + 1);
        if (!waiting.size) done();
      };
    });
  await Promise.all(relays.map(one));
  return kept;
}
