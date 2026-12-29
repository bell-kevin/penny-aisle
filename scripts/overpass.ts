/** Asks OpenStreetMap's Overpass servers. They are shared and free, so this asks one thing at a time and waits its turn. */
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const AGENT = { 'User-Agent': 'penny-aisle/1.0' };
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The main server says when it has room for this address again. Half a minute if it doesn't. */
async function room(): Promise<number> {
  try {
    const text = await (await fetch(SERVERS[0].replace('interpreter', 'status'), { headers: AGENT, signal: AbortSignal.timeout(20000) })).text();
    if (/slots? available now/i.test(text)) return 1;
    const waits = [...text.matchAll(/in (-?\d+) seconds/g)].map((m) => Number(m[1]));
    return waits.length ? Math.max(1, Math.min(...waits)) : 30;
  } catch {
    return 30;
  }
}

/** The elements that answer a query. An answer that isn't `good` counts as none, and it asks again, five times in all. */
export async function askOverpass<T>(label: string, query: string, good: (elements: T[]) => boolean = () => true): Promise<T[]> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const url = SERVERS[attempt === 3 ? 1 : 0];
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: AGENT, signal: AbortSignal.timeout(180000) });
      if (res.ok) {
        const body = (await res.json()) as { elements: T[]; remark?: string };
        if (!body.remark && good(body.elements)) return body.elements;
        console.log(label, 'got no good answer', body.remark ?? '');
      } else console.log(label, 'answered', res.status);
    } catch (e) {
      console.log(label, String(e));
    }
    await wait(1000 * Math.min(120, (await room()) + 3 + 5 * attempt));
  }
  throw new Error(`No answer for ${label}`);
}
