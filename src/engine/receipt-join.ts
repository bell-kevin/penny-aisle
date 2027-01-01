// A long receipt takes two or three pictures. They overlap by a few rows, and
// what is on both must count once.

const bare = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** How alike two rows are, from 0 to 1, by the pairs of letters they share. */
export function alike(a: string, b: string): number {
  const [x, y] = [bare(a), bare(b)];
  if (x === y) return x ? 1 : 0;
  if (x.length < 2 || y.length < 2) return 0;
  const pairs = new Map<string, number>();
  for (let i = 0; i < x.length - 1; i++) pairs.set(x.slice(i, i + 2), (pairs.get(x.slice(i, i + 2)) ?? 0) + 1);
  let both = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const p = y.slice(i, i + 2);
    const n = pairs.get(p) ?? 0;
    if (n > 0) {
      both++;
      pairs.set(p, n - 1);
    }
  }
  return (2 * both) / (x.length + y.length - 2);
}

/** Puts the rows of the next picture after those of the one before, without what both of them show. */
export function joinRows<T extends { text: string }>(first: T[], next: T[]): T[] {
  if (!first.length || !next.length) return [...first, ...next];
  let best = { at: first.length, score: 0 };
  // `shift` is the row of the first picture where the next one begins.
  for (let shift = 0; shift < first.length; shift++) {
    const shared = Math.min(first.length - shift, next.length);
    let sum = 0;
    let good = 0;
    for (let i = 0; i < shared; i++) {
      const s = alike(first[shift + i]!.text, next[i]!.text);
      sum += s;
      if (s > 0.7) good++;
    }
    // Rows cut by the edge of a picture read badly, so most have to match, not all.
    if (good >= Math.max(1, shared * 0.5) && (good >= 2 || shared === 1) && sum > best.score) best = { at: shift, score: sum };
  }
  if (!best.score) return [...first, ...next];
  // The seam goes through the middle of what they share, where both pictures are sharp.
  const shared = Math.min(first.length - best.at, next.length);
  const half = Math.ceil(shared / 2);
  return [...first.slice(0, best.at + half), ...next.slice(half)];
}
