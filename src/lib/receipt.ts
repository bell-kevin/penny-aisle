// From a picture of a receipt to a list of prices to look over. The pictures
// live in the page's memory until the list is saved or thrown away. They are
// never kept and never sent.

import { useSyncExternalStore } from 'react';
import { readReceipt } from '../engine/receipt.ts';
import type { PrintRow, Receipt } from '../engine/receipt.ts';
import { joinRows } from '../engine/receipt-join.ts';
import { today } from '../engine/prices.ts';
import { isHere, prepare, read, rest } from '../reader/index.ts';
import { toRows } from '../reader/rows.ts';
import type { Row } from '../reader/rows.ts';

interface PhotoRow extends PrintRow {
  /** Where it is, for showing just this row of the picture. */
  from: { canvas: HTMLCanvasElement; row: Row };
}

export interface Reading {
  phase: 'idle' | 'ask' | 'loading' | 'reading' | 'check' | 'nothing' | 'failed';
  done: number;
  /** How many pictures of this receipt were read. */
  pictures: number;
  receipt: Receipt | null;
  /** Counts receipts, so that a new one starts a new list. */
  turn: number;
  problem: 'picture' | 'reader';
}

const IDLE: Reading = { phase: 'idle', done: 0, pictures: 0, receipt: null, turn: 0, problem: 'reader' };
let state = IDLE;
let rows: PhotoRow[] = [];
let waiting: Blob[] = [];
let run = 0;
const listeners = new Set<() => void>();
function set(patch: Partial<Reading>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const useReading = (): Reading =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => state);

/** Forgets the receipt and its pictures. */
export function stopReading() {
  run++;
  rows = [];
  waiting = [];
  rest();
  set({ ...IDLE, turn: state.turn + 1 });
}

const LONGEST = 4200;
async function open(blob: Blob): Promise<HTMLCanvasElement> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // Safari opens iPhone pictures (HEIC) in an <img> but not always here.
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode().finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
    source = img;
  }
  const [w, h] = 'naturalWidth' in source ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
  const scale = Math.min(1, LONGEST / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ('close' in source) source.close();
  return canvas;
}

function turned(canvas: HTMLCanvasElement, quarters: number): HTMLCanvasElement {
  if (!quarters) return canvas;
  const out = document.createElement('canvas');
  const sideways = quarters % 2 !== 0;
  out.width = sideways ? canvas.height : canvas.width;
  out.height = sideways ? canvas.width : canvas.height;
  const ctx = out.getContext('2d')!;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((quarters * Math.PI) / 2);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return out;
}

/** Reads pictures of a receipt: a new one, or with `more`, the next part of the one on screen. */
export async function readPictures(files: Blob[], more = false) {
  if (!files.length) return;
  const mine = ++run;
  waiting = files;
  if (!more) {
    rows = [];
    set({ ...IDLE, turn: state.turn + 1, phase: 'loading' });
  }
  if (await isHere()) await goOn();
  else if (mine === run) set({ phase: 'ask' });
}

/** Goes on once the person agreed to get the reader. */
export async function goOn() {
  const mine = ++run;
  const files = waiting;
  set({ phase: 'loading', done: 0 });
  try {
    await prepare((done) => mine === run && set({ done }));
  } catch {
    if (mine === run) set({ phase: 'failed', problem: 'reader' });
    return;
  }
  const now = today();
  let opened = 0;
  for (const [i, file] of files.entries()) {
    if (mine !== run) return;
    set({ phase: 'reading', done: i / files.length });
    let canvas: HTMLCanvasElement;
    try {
      canvas = await open(file);
    } catch {
      continue;
    }
    opened++;
    try {
      const seen = await read(canvas, now, (done) => mine === run && set({ done: (i + done) / files.length }));
      if (mine !== run) return;
      const upright = turned(canvas, seen.turned);
      const fresh = toRows(seen.lines).map((row): PhotoRow => ({ text: row.text, sure: row.sure, from: { canvas: upright, row } }));
      rows = joinRows(rows, fresh);
    } catch {
      if (mine === run) set({ phase: 'failed', problem: 'reader' });
      return;
    }
  }
  if (mine !== run) return;
  waiting = [];
  rest();
  if (!opened) return set({ phase: 'failed', problem: 'picture' });
  const receipt = readReceipt(rows, now);
  set({ receipt, pictures: state.pictures + opened, phase: receipt.items.length ? 'check' : 'nothing' });
}

/** Back to the list, when adding another picture was called off. */
export function backToList() {
  run++;
  waiting = [];
  if (state.receipt?.items.length) set({ phase: 'check' });
  else stopReading();
}

const strips = new WeakMap<PhotoRow, string>();
/** One row of the picture, straightened: the item and its price, and nothing else of the receipt. */
export function stripOf(index: number): string | null {
  const r = rows[index];
  if (!r) return null;
  const had = strips.get(r);
  if (had) return had;
  const { canvas, row } = r.from;
  const boxes = row.lines.map((l) => l.box);
  const a = boxes[0]!;
  const b = boxes[boxes.length - 1]!;
  const from = [a.cx - (a.ux * a.w) / 2, a.cy - (a.uy * a.w) / 2] as const;
  const to = [b.cx + (b.ux * b.w) / 2, b.cy + (b.uy * b.w) / 2] as const;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const height = Math.max(...boxes.map((x) => x.h));
  const scale = Math.min(1.5, 720 / length);
  const out = document.createElement('canvas');
  out.width = Math.round((length + height) * scale);
  out.height = Math.round(height * 1.25 * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.scale(scale, scale);
  ctx.rotate(-Math.atan2(to[1] - from[1], to[0] - from[0]));
  ctx.drawImage(canvas, -(from[0] + to[0]) / 2, -(from[1] + to[1]) / 2);
  const url = out.toDataURL('image/jpeg', 0.8);
  strips.set(r, url);
  return url;
}
