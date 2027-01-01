// Puts the pieces of print back on the rows they came from. A receipt is
// rarely flat: it curls and folds, so each piece is followed along the
// direction that the print around it runs in, not along the photo's edge.

import type { ReadLine } from './read.ts';

export interface Row {
  text: string;
  /** How sure the reader is of each character of the text. */
  sure: number[];
  lines: ReadLine[];
}

export function toRows(lines: ReadLine[]): Row[] {
  if (!lines.length) return [];
  const left = Math.min(...lines.map((l) => l.box.cx - l.box.w / 2));
  const right = Math.max(...lines.map((l) => l.box.cx + l.box.w / 2));
  const mid = (left + right) / 2;
  const height = [...lines].sort((a, b) => a.box.h - b.box.h)[lines.length >> 1]!.box.h;

  /** How steeply the print runs around here. Long pieces know best. */
  const slope = (l: ReadLine) => {
    let sum = 0;
    let weight = 0;
    for (const o of lines) {
      const near = Math.abs(o.box.cy - l.box.cy) / height;
      if (near > 4 || o.box.w < o.box.h * 1.5 || Math.abs(o.box.ux) < 0.7) continue;
      const w = (o.box.w / o.box.h) ** 2 / (1 + near * near);
      sum += (o.box.uy / o.box.ux) * w;
      weight += w;
    }
    return weight ? sum / weight : 0;
  };
  const placed = lines.map((line) => ({ line, y: line.box.cy + (mid - line.box.cx) * slope(line), x0: line.box.cx - line.box.w / 2, x1: line.box.cx + line.box.w / 2 })).sort((a, b) => a.y - b.y);

  const rows: (typeof placed)[] = [];
  for (const p of placed) {
    // It goes on the row it is closest to, unless something stands there already.
    let best: { row: typeof placed; off: number } | null = null;
    for (const row of rows.slice(-4)) {
      const off = Math.abs(row.reduce((s, o) => s + o.y * (o.x1 - o.x0), 0) / row.reduce((s, o) => s + o.x1 - o.x0, 0) - p.y);
      const taken = row.some((o) => Math.min(o.x1, p.x1) - Math.max(o.x0, p.x0) > Math.min(o.x1 - o.x0, p.x1 - p.x0) * 0.3);
      if (off < Math.min(height, p.line.box.h) * 0.5 && !taken && (!best || off < best.off)) best = { row, off };
    }
    if (best) best.row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => {
    const parts = row.sort((a, b) => a.x0 - b.x0).map((p) => p.line);
    return { text: parts.map((l) => l.text).join(' '), sure: parts.flatMap((l, i) => (i ? [1, ...l.sure] : l.sure)), lines: parts };
  });
}
