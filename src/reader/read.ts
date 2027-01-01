// Finds the lines of print in a photo and reads them. Two small neural
// networks do the work: one marks where the lines are, the other reads one
// line. Both run on the phone; the photo goes nowhere.
//
// A receipt is long and thin and its print is small, so when the first look
// finds small print, the part with print on it is looked at again in closer
// pieces.

import { type Box, boxesFrom, cutLine, forFinding, type Picture, type Tensor, turn } from './picture.ts';

export interface Output {
  data: Float32Array;
  dims: readonly number[];
}
export interface Models {
  find(input: Tensor): Promise<Output>;
  read(input: Tensor): Promise<Output>;
  /** What the reader's classes mean. Class 0 is "nothing", the last one a space. */
  characters: string[];
}

export interface ReadLine {
  text: string;
  /** How sure the reader is of each character of the text, from 0 to 1. */
  sure: number[];
  box: Box;
}

export interface Reading {
  lines: ReadLine[];
  /** Quarter turns clockwise that made the text upright. */
  turned: number;
}

const HEIGHT = 48;

/** Receipts are printed with plain characters, so a smudge can't become an accent. */
const plain = new WeakMap<string[], number[]>();
function classes(characters: string[]): number[] {
  let list = plain.get(characters);
  if (!list) {
    list = [0, ...characters.flatMap((c, i) => (c >= '!' && c <= '~' ? [i + 1] : [])), characters.length + 1];
    plain.set(characters, list);
  }
  return list;
}

function decode(out: Output, characters: string[]): { text: string; sure: number[] } {
  const [, steps, width] = out.dims as [number, number, number];
  const use = classes(characters);
  let text = '';
  const sure: number[] = [];
  let last = 0;
  for (let t = 0; t < steps; t++) {
    let k = 0;
    let p = -1;
    for (const i of use) if (out.data[t * width + i]! > p) [k, p] = [i, out.data[t * width + i]!];
    if (k && k === last) sure[sure.length - 1] = Math.max(sure[sure.length - 1]!, p);
    else if (k) {
      text += characters[k - 1] ?? ' ';
      sure.push(p);
    }
    last = k;
  }
  return { text, sure };
}

async function readLine(img: Picture, box: Box, models: Models): Promise<ReadLine | null> {
  const { text, sure } = decode(await models.read(cutLine(img, box, HEIGHT)), models.characters);
  const from = text.search(/\S/);
  if (from < 0) return null;
  const end = text.trimEnd().length;
  return { text: text.slice(from, end), sure: sure.slice(from, end), box };
}

async function findLines(img: Picture, models: Models, longest?: number): Promise<Box[]> {
  const { input, sx, sy } = forFinding(img, longest);
  const out = await models.find(input);
  return boxesFrom(out.data, out.dims[3]!, out.dims[2]!, sx, sy);
}

/** A part of a picture, as a picture of its own. */
export function part(img: Picture, x: number, y: number, w: number, h: number): Picture {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) data.set(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4), r * w * 4);
  return { data, width: w, height: h };
}

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

/** How well a few of the longest lines read. */
async function tryOut(img: Picture, boxes: Box[], models: Models): Promise<number> {
  const some = [...boxes].sort((a, b) => b.w - a.w).slice(0, 5);
  if (!some.length) return 0;
  const lines = await Promise.all(some.map((b) => readLine(img, b, models)));
  return mean(lines.map((l) => (l ? mean(l.sure) : 0)));
}

/** The size that print should have in the line finder's eyes, in its pixels. */
const GOOD_PRINT = 22;
/** What the line finder looks at in one go: a phone can hold this much. */
const PIECE = 1120;

/**
 * Looks again, closer, at the part of the picture with print on it. Pieces
 * overlap by a few lines, and a line found twice is kept once.
 */
async function lookCloser(img: Picture, first: Box[], models: Models): Promise<Box[]> {
  const print = middle(first.map((b) => b.h));
  const pad = print * 2;
  const reach = (b: Box) => [Math.abs(b.ux) * b.w + Math.abs(b.uy) * b.h, Math.abs(b.uy) * b.w + Math.abs(b.ux) * b.h].map((n) => n / 2) as [number, number];
  const x0 = Math.max(0, Math.floor(Math.min(...first.map((b) => b.cx - reach(b)[0])) - pad));
  const x1 = Math.min(img.width, Math.ceil(Math.max(...first.map((b) => b.cx + reach(b)[0])) + pad));
  const y0 = Math.max(0, Math.floor(Math.min(...first.map((b) => b.cy - reach(b)[1])) - pad));
  const y1 = Math.min(img.height, Math.ceil(Math.max(...first.map((b) => b.cy + reach(b)[1])) + pad));
  const w = x1 - x0;
  const h = y1 - y0;
  // Never larger than the photo itself, and wide enough to hold the whole width.
  const scale = Math.min(1, GOOD_PRINT / print, PIECE / w);
  const tall = Math.round(PIECE / scale);
  if (h <= tall * 1.1 && Math.max(w, h) * scale <= PIECE * 1.1) return findIn(img, x0, y0, w, h, models);
  const overlap = Math.round(print * 4);
  const count = Math.ceil((h - overlap) / (tall - overlap));
  const step = count > 1 ? (h - tall) / (count - 1) : 0;
  const out: Box[] = [];
  for (let i = 0; i < count; i++) {
    const top = Math.round(y0 + step * i);
    const size = Math.min(tall, y1 - top);
    for (const b of await findIn(img, x0, top, w, size, models)) {
      // A line cut by the edge of a piece is whole in the next one.
      const half = reach(b)[1];
      if ((i > 0 && b.cy - half < top + 3) || (i < count - 1 && b.cy + half > top + size - 3)) continue;
      const twin = out.findIndex((o) => Math.hypot(o.cx - b.cx, o.cy - b.cy) < Math.max(o.h, b.h) * 0.6 + Math.abs(o.w - b.w) / 2 && Math.abs((b.cx - o.cx) * o.uy - (b.cy - o.cy) * o.ux) < o.h * 0.5);
      if (twin < 0) out.push(b);
      else if (out[twin]!.w < b.w) out[twin] = b;
    }
  }
  return out;
}

async function findIn(img: Picture, x: number, y: number, w: number, h: number, models: Models): Promise<Box[]> {
  const boxes = await findLines(part(img, x, y, w, h), models, PIECE);
  return boxes.map((b) => ({ ...b, cx: b.cx + x, cy: b.cy + y }));
}

/**
 * Reads a photo from top to bottom. `enough` is asked now and then whether the
 * rest is worth reading: what follows a receipt's total is the card and the
 * small print.
 */
export async function readPicture(photo: Picture, models: Models, progress: (done: number) => void = () => {}, enough: (texts: string[]) => boolean = () => false): Promise<Reading> {
  let img = photo;
  let turned = 0;
  let boxes = await findLines(img, models);
  progress(0.08);
  // Lying on its side or upside down: turn it until it reads well.
  const area = (list: Box[]) => list.reduce((s, b) => s + b.w * b.h, 0);
  const sideways = area(boxes.filter((b) => b.h > b.w * 1.5)) > area(boxes) / 2;
  const tries = sideways ? [1, 3] : boxes.length && (await tryOut(img, boxes, models)) < 0.8 ? [0, 2] : [];
  let best = -1;
  for (const q of tries) {
    const t = q ? turn(photo, q) : photo;
    const found = q ? await findLines(t, models) : boxes;
    const s = await tryOut(t, found, models);
    if (s > best + 0.05) {
      best = s;
      img = t;
      turned = q;
      boxes = found;
    }
  }
  progress(0.15);
  const print = middle(boxes.map((b) => b.h));
  if (boxes.length > 3 && print * Math.min(1, PIECE / Math.max(img.width, img.height)) < GOOD_PRINT * 0.9) boxes = await lookCloser(img, boxes, models);
  progress(0.3);

  // From top to bottom, along the tilt of the print.
  const tilt = boxes.reduce((t, b) => t + b.uy * b.w, 0) / (boxes.reduce((t, b) => t + b.ux * b.w, 0) || 1);
  boxes.sort((a, b) => a.cy - a.cx * tilt - (b.cy - b.cx * tilt));
  const lines: ReadLine[] = [];
  for (const [i, b] of boxes.entries()) {
    const line = await readLine(img, b, models);
    if (line && /[a-z\d]/i.test(line.text)) lines.push(line);
    progress(0.3 + (0.7 * (i + 1)) / boxes.length);
    if (i % 8 === 7 && enough(lines.map((l) => l.text))) break;
  }
  return { lines, turned };
}
