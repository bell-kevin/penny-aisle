// Turns the rows of print on a receipt into what was bought and what it cost.
//
// The receipt checks the reading: when the prices add up to the subtotal it
// prints, every one of them was read right. Everything that isn't an item (the
// member number, the card, the cashier, the time) is passed over and never
// leaves this file.

import { dayOf } from './prices.ts';

/** A row of print, and how sure the reader is of each of its characters. */
export interface PrintRow {
  text: string;
  sure: number[];
}

export interface Bought {
  /** As printed, without codes, flags and price. */
  name: string;
  /** The store's item number or the barcode digits, when the row has one. */
  code: string;
  /** What one package costs, or a pound of something weighed, after the store's own discount. */
  cents: number;
  /** Weighed at the register, so `cents` is for a pound. */
  weighed: boolean;
  /** How many packages. */
  count: number;
  /** What the row says was paid. */
  paid: number;
  /** The regular price, when it was on sale. */
  was?: number;
  /** False when the price could have been misread. */
  clear: boolean;
  /** Which row it is on. */
  row: number;
}

export interface Receipt {
  items: Bought[];
  /** What the items should add up to, as printed. */
  subtotal: number | null;
  /** True when they do. */
  addsUp: boolean;
  /** Days since 1970, or null when no date could be read. The time of day is left alone. */
  day: number | null;
  /** The rows above the first item, for recognizing the store. */
  top: string[];
}

const LETTERS: Record<string, string> = { '0': 'O', '1': 'I', '5': 'S', '8': 'B', '|': 'I' };
/** Undoes the reader's mix-ups of letters and digits inside words: "SUBT0TAL". */
export const words = (text: string) => text.toUpperCase().replace(/[A-Z0-9|]+/g, (w) => ((w.match(/[A-Z]/g)?.length ?? 0) * 2 > w.length ? w.replace(/[0158|]/g, (c) => LETTERS[c]!) : w));
const DIGITS: Record<string, string> = { O: '0', o: '0', D: '0', S: '5', s: '5', B: '8', l: '1', I: '1', '|': '1' };
const digits = (text: string) => text.replace(/[OoDSsBlI|]/g, (c) => DIGITS[c]!);

const N = '[\\dOoDSsBlI|]';
/** "7.25 OZ" and "1.50 LB" end a row too, and are no prices. */
const UNIT = '(?:[O0]?Z|LBS?|CT|PK|GAL|ML|QT|PT|KG|EA|IN|FT)\\b';
/** A price at the end of a row, with what may stand around it: a dollar sign, a minus, tax letters. */
const PRICE = new RegExp(`(?:^|[\\s$]|(?<=\\d{4}[A-Z]?))([-(]\\s?)?\\$?\\s?(${N}{0,3})\\s?([.,]|\\s(?=\\d\\d(?:\\s|$)))\\s?(${N}{2})([147lI|])?\\)?\\s?(-)?(?:\\s*[*]?(?!${UNIT})(?:[A-Z]{1,3}\\d?|[A-Z]\\s[A-Z]|[*147]))?[.,;:'\`]*$`);

interface Price {
  cents: number;
  /** Where it starts in the text. */
  at: number;
  clear: boolean;
}

function priceAtEnd({ text, sure }: PrintRow): Price | null {
  const m = PRICE.exec(text);
  if (!m) return null;
  const [all, before, whole, dot, part, extra, after] = m as unknown as [string, string?, string?, string?, string?, string?, string?];
  const cents = Number(digits(whole || '0')) * 100 + Number(digits(part!));
  if (!Number.isFinite(cents)) return null;
  const at = m.index + all.length - all.trimStart().length;
  const from = at + all.trimStart().indexOf(whole || dot!);
  const seen = sure.slice(from, from + (whole?.length ?? 0) + 3);
  const clear = !extra && dot!.trim() !== '' && /^\d*$/.test(whole!) && /^\d\d$/.test(part!) && Math.min(...seen) > 0.6;
  return { cents: before || after ? -cents : cents, at, clear };
}

interface Count {
  /** How many, or how many pounds. */
  n: number;
  /** What one of them, or a pound, costs. */
  each: number;
  weighed: boolean;
  /** What is printed before it, such as the name. */
  name: string;
}

const money = String.raw`\$?\s?(\d{0,3}[.,]\d{2,3})`;
const WEIGHED = new RegExp(String.raw`(?:^|\s)(\d{0,2}[.,]\d{1,3})\s*(?:LBS?|IBS?|1BS?|#)\b\.?\s*(?:NET)?\s*[^\d.,$]{0,3}\s*(?:(?:1|I|L)\s*(?:LB|IB|1B)\.?\s*/\s*)?${money}(?:\s*\$?\s*/?\s*(?:LB|IB|1B)\b)?`);
const COUNTED = new RegExp(String.raw`(?:^|\s)(\d{1,2})\s*(?:EA\b|CT\b|PCS?\b|QTY\b)?\s*(?:@|AT\b|X\b|FOR\b)\s*(?:(\d{1,2})\s*(?:/|FOR\b|F0R\b)\s*)?${money}(?:\s*/?\s*(?:EA(?:CH)?|FA|E|F)\b)?`);

/** The same with a count that can't be read: "SEA @ 1.99/EA" still says what one costs. */
const EACH_ONLY = new RegExp(String.raw`^\W*[\dA-Z]{0,2}\s*EA\s*@\s*${money}`);

function countIn(text: string): (Count & { end: number }) | null {
  const t = text.toUpperCase();
  const w = WEIGHED.exec(t);
  const num = (s: string) => Number(s.replace(',', '.'));
  if (w) return { n: num(w[1]!), each: num(w[2]!) * 100, weighed: true, name: text.slice(0, w.index).trim(), end: w.index + w[0].length };
  const c = COUNTED.exec(t);
  if (c && Number(c[1]) > 0) return { n: Number(c[1]), each: (num(c[3]!) * 100) / Number(c[2] ?? 1), weighed: false, name: text.slice(0, c.index).trim(), end: c.index + c[0].length };
  const u = EACH_ONLY.exec(t);
  if (u) return { n: 0, each: num(u[1]!) * 100, weighed: false, name: '', end: u.index + u[0].length };
  return null;
}
/**
 * Whether a count and a price belong together, and the count as it must have
 * been: one misread digit can be worked out from the other two numbers. A few
 * cents of slack, because registers round in their own ways.
 */
function fit(c: Count, cents: number): Count | null {
  if (c.n > 0 && Math.abs(c.n * c.each - cents) <= (c.weighed ? 2.5 : 1.5)) return c;
  if (c.weighed || cents <= 0) return null;
  const n = cents / c.each;
  if (c.n === 0) return n >= 1.9 && n < 40 && Math.abs(n - Math.round(n)) < 0.02 ? { ...c, n: Math.round(n) } : null;
  const each = cents / c.n;
  const [a, b] = [String(each), String(Math.round(c.each))];
  return Number.isInteger(each) && a.length === b.length && [...a].filter((d, i) => d !== b[i]).length === 1 ? { ...c, each } : null;
}

const SUBTOTAL = /\bSUB\s*-?\s*T[O0]T|\bSUBT/;
const TOTAL = /^\W*(?:[A-Z]{0,2}\W+)?(?:ORDER |GRAND |NET |YOUR |PURCHASE )?(?:TOTAL|T0TAL|BALANCE(?: DUE)?|AMOUNT DUE|TOTAL DUE|TOTAL AMOUNT|TO PAY)\W*(?:USD)?\W*$/;
const TAX = /\b(?:SALES |STATE |FOOD |LOCAL |COUNTY )*(?:TAX|[1I]AX)\s?\d?\b/;
const PAID = /^\W*(?:VISA|MASTERCARD|AMEX|DISCOVER|DEBIT|CREDIT|CASH|EBT|SNAP(?! PEA)|CHANGE|TEND|PAYMENT|CARD|GIFT CARD|APPLE PAY|AMOUNT)\b/;
/** Rows with a price that are no item: what it would have cost, what was saved, and the like. */
const REGULAR = /\b(?:REG(?:ULAR)?\.? ?PRICE|REG\b|WAS\b|ORIG(?:INAL)? ?PRICE|RETAIL PRICE)/;
const SAVED = /SAV(?:ED|INGS?|E)\b|\bSALE\b|DISCOUNT|PROMO|MARKDOWN|MEMBER PRICE|CARD PRICE|\bDEAL\b|\bOFF\b|INSTANT|PRICE CUT|REDUCED/;
/** A coupon is this shopper's own. It says nothing about what the store charges. */
const COUPON = /C[O0]UP[O0]N|\bCPNS?\b|\bMFR?\b|\bMFG\b|REWARD|\bCIRCLE\b|BONUS|\bEMPLOYEE|ASSOCIATE|DIGITAL|PERSONAL|FOR U\b|RECEIPT OFFER/;
const FEE = /\bDEPOSIT\b|\bCRV\b|REDEM|RECYCL|\bBAG FEE\b|\bBAG CHARGE\b|BOTTLE DEP|\bDEP\b|ROUND ?UP|DONAT|DELIVERY|\bTIP\b|SERVICE FEE|MEMBERSHIP/;
const VOID = /\bV[O0][I1]D/;
const NOT_ITEMS = /^\W*(?:ST#|OP#|TE#|TR#|TC#|REF\b|AID\b|AUTH|APPR|ACCT|ACCOUNT|TERMINAL|TRANS|INVOICE|SEQ|MEMBER\b|CASHIER|STORE\b|TEL\b|PHONE|ITEMS? |# ITEMS|NUMBER OF|TOTAL NUMBER|YOU SAVED|TOTAL SAV|POINTS|FUEL)/;

/** A name has a word in it. */
const NAME = /[A-Z]{3}|[A-Z]{2}.*[A-Z]{2}/i;

const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
/** The day printed on the receipt: the latest one that isn't in the future, since "return by" dates are. */
export function dayIn(texts: string[], today: number): number | null {
  const found: number[] = [];
  const add = (y: number, m: number, d: number) => {
    const year = y < 100 ? 2000 + y : y;
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
    const day = dayOf(`${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    if (Number.isFinite(day) && day <= today && day > today - 3650) found.push(day);
  };
  for (const row of texts) {
    // "EXPIRES 08/10/18" says when it can still be returned.
    const text = row.replace(/\b(EXPIRES?|EXP|RETURN\w*|VALID|THROUGH|THRU|UNTIL|BEFORE|BY)\b.*$/i, '');
    for (const m of text.matchAll(/(?<!\d[/.-]?)(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(20\d\d|\d\d)(?![\d/-])/g)) add(Number(m[3]), Number(m[1]), Number(m[2]));
    for (const m of text.matchAll(/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g)) add(Number(m[1]), Number(m[2]), Number(m[3]));
    for (const m of text.toUpperCase().matchAll(/\b([A-Z]{3})[A-Z]*\.?\s?(\d{1,2}),?\s?(20\d\d)\b/g)) add(Number(m[3]), MONTHS.indexOf(m[1]!) + 1, Number(m[2]));
  }
  return found.length ? Math.max(...found) : null;
}

/** Whether what has been read so far has it all: the total, the lines right after it, and the day. */
export function readEnough(texts: string[], today: number): boolean {
  const at = texts.findIndex((t) => SUBTOTAL.test(words(t)) || TOTAL.test(words(t).replace(/[\d.,$\s]+$/, '')));
  return at >= 0 && texts.length > at + 14 && dayIn(texts, today) !== null;
}

/** Takes the item number, the barcode and the register's own letters off a name. */
function nameAndCode(text: string): { name: string; code: string } {
  let t = text.replace(/[|_~`"{}[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  let code = '';
  // Costco prints an E for food, then the item number.
  const front = /^\W*(?:[A-Z]\s)?(\d{4,14})\b\W*(?=.*[A-Z]{2})/i.exec(t);
  if (front) {
    code = front[1]!;
    t = t.slice(front[0].length);
  }
  const back = /\s*(?:\b(\d{6,14})|(?<!\d)(\d{11,14}))\s?[A-Z]{0,2}\b\W*$/.exec(t);
  if (back && /[A-Z]{2}/i.test(t.slice(0, back.index))) {
    code ||= (back[1] ?? back[2])!;
    t = t.slice(0, back.index);
  }
  t = t
    .replace(/^(?:WT|SC|PC|E|F|T|\*|#|\(?\d{1,2}\))\s+(?=\S*[A-Z]{2})/, '')
    // "C0FFEE" and "0RG" have no zero in them.
    .replace(/(?<=[A-Z])0(?=[A-Z])|\b0(?=[A-Z]{2})/gi, 'O')
    .replace(/\s+[$@*-]+$/, '')
    // Any long number left over could be anyone's. It is no name.
    .replace(/\d{6,}/g, ' ')
    .replace(/^[^A-Za-z\d%]+|[^A-Za-z\d%)]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { name: t.slice(0, 48), code };
}

interface Entry extends Bought {
  /** The store's own discounts on this item, in cents: taken off with a minus, or said without one. */
  off: number;
  said: number;
  count_?: Count;
}

export function readReceipt(rows: PrintRow[], today: number): Receipt {
  const entries: Entry[] = [];
  const other: { cents: number; saved: boolean }[] = [];
  let waiting: Count | null = null;
  let above: { text: string; row: number } | null = null;
  let regular: number | null = null;
  let end = -1;
  let first = -1;

  for (const [i, row] of rows.entries()) {
    const text = words(row.text);
    const price = priceAtEnd(row);
    const label = price ? text.slice(0, price.at) : text;
    if (SUBTOTAL.test(text) || (TOTAL.test(label) && (entries.length || price))) {
      end = i;
      break;
    }
    if (entries.length && price && ((TAX.test(label) && !/[A-Z]{4,}.*[A-Z]{4,}.*[A-Z]{4,}/.test(label)) || (PAID.test(label) && !SAVED.test(label)))) {
      end = i;
      break;
    }
    const last = entries[entries.length - 1];
    // "$3.50 ea or 2/$5.50" is an offer, not something bought.
    if (/\bEA(?:CH)?\b\s*OR\s*\d\s?\/\s?\$?\d/.test(row.text.toUpperCase())) continue;

    let count = countIn(row.text);
    // "GROUND BEEF 1.35LB 8.76": that is the size and the price, not a price for a pound.
    if (count?.weighed && price && price.at < count.end - 1 && /[A-Z]{3}/i.test(count.name) && !/[@/]/.test(row.text.slice(count.name.length))) count = null;
    if (count) {
      const whole = price && price.at >= count.end - 1 ? fit(count, price.cents) : null;
      const { name, code } = nameAndCode(count.name);
      const after = last && !last.count_ ? fit(count, last.paid) : null;
      if (whole && price) {
        // The row has it all: how many, what each costs, and what that makes.
        const from = /[A-Z]{2}/i.test(name) ? { name, code } : above ? nameAndCode(above.text) : { name: '', code: '' };
        if (first < 0) first = above?.row ?? i;
        entries.push({ ...from, cents: price.cents, weighed: false, count: 1, paid: price.cents, clear: price.clear, row: above && !/[A-Z]{2}/i.test(name) ? above.row : i, off: 0, said: 0, count_: whole });
      } else if (after) last!.count_ = after;
      else {
        waiting = count;
        if (/[A-Z]{3}/i.test(name)) above = { text: count.name, row: i };
        continue;
      }
      above = null;
      waiting = null;
      continue;
    }

    if (!price) {
      above = NAME.test(text) && !VOID.test(text) ? { text: row.text, row: i } : null;
      continue;
    }
    if (REGULAR.test(label)) {
      if (last) last.was = Math.max(last.was ?? 0, price.cents);
      else regular = price.cents;
      continue;
    }
    if (NOT_ITEMS.test(label) || price.cents === 0) continue;
    if (FEE.test(label)) {
      other.push({ cents: price.cents, saved: false });
      continue;
    }
    if (price.cents < 0 || SAVED.test(label) || COUPON.test(label)) {
      const cents = -Math.abs(price.cents);
      // Something taken back: the same price again, with a minus.
      const gone = entries.findLastIndex((e) => e.paid === -cents && (VOID.test(label) || VOID.test(words(rows[i - 1]?.text ?? '')) || nameAndCode(row.text.slice(0, price.at)).name === e.name));
      if (price.cents < 0 && gone >= 0) {
        entries.splice(gone, 1);
        continue;
      }
      const savings = price.cents > 0;
      // Costco names the item the discount is for: "/ 1234567".
      const about = /\/\s?(\d{4,8})\b/.exec(row.text)?.[1];
      const item = (about && entries.findLast((e) => e.code === about)) || last;
      if (item && !COUPON.test(label) && -cents < item.paid) item[savings ? 'said' : 'off'] -= cents;
      other.push({ cents, saved: savings });
      continue;
    }

    const own = nameAndCode(row.text.slice(0, price.at));
    // A lone number about as large as everything so far is the subtotal, with its word unread.
    const soFar = entries.reduce((s, e) => s + e.paid - e.off - e.said, 0);
    if (!NAME.test(own.name) && entries.length > 2 && price.cents > soFar * 0.7) {
      end = i;
      break;
    }
    const named = NAME.test(own.name) ? { ...own, row: i } : above && above.row === i - 1 ? { ...nameAndCode(above.text), code: own.code || nameAndCode(above.text).code, row: above.row } : null;
    above = null;
    if (!named || !NAME.test(named.name)) continue;
    if (first < 0) first = i;
    const entry: Entry = { name: named.name, code: named.code, cents: price.cents, weighed: false, count: 1, paid: price.cents, clear: price.clear, row: named.row, off: 0, said: 0 };
    if (regular) entry.was = regular;
    regular = null;
    const counted = waiting && fit(waiting, price.cents);
    if (counted) entry.count_ = counted;
    // A count that fits nothing: one of the two was misread.
    else if (waiting) entry.clear = false;
    waiting = null;
    entries.push(entry);
  }

  // What the receipt itself says it comes to.
  let subtotal: number | null = null;
  let total: number | null = null;
  let tax = 0;
  if (end >= 0)
    for (const row of rows.slice(end, end + 12)) {
      const price = priceAtEnd(row);
      if (!price || price.cents < 0) continue;
      const label = words(row.text).slice(0, price.at);
      if (row === rows[end] && !/[A-Z]{3}/.test(label)) subtotal = price.cents;
      else if (SUBTOTAL.test(label)) subtotal ??= price.cents;
      else if (TAX.test(label) && !/TOTAL TAX|TAX TOTAL/.test(label)) tax += price.cents;
      else if (TOTAL.test(label)) total ??= price.cents;
    }
  subtotal ??= total === null ? null : total - tax;

  // Some stores print what you pay and then mention what you saved. Others
  // print the regular price and then take something off. Adding up tells.
  const sum = entries.reduce((s, e) => s + e.paid, 0);
  const minus = other.filter((o) => !o.saved).reduce((s, o) => s + o.cents, 0);
  const saved = other.filter((o) => o.saved).reduce((s, o) => s + o.cents, 0);
  const taken = other.filter((o) => o.cents < 0).reduce((s, o) => s + o.cents, 0);
  const fees = minus - other.filter((o) => !o.saved && o.cents < 0).reduce((s, o) => s + o.cents, 0);
  const is = (n: number) => subtotal !== null && Math.abs(subtotal - n) <= 0.5;
  const mentioned = is(sum + fees) && taken !== 0;
  const addsUp = mentioned || is(sum) || is(sum + minus) || is(sum + minus + saved);
  // Without that proof: a minus was taken off, and "YOU SAVED 0.50" was only said.
  const applies = { off: !mentioned, said: !mentioned && is(sum + minus + saved) && saved !== 0 };

  const items = entries.filter((e) => NAME.test(e.name)).map(({ off, said, count_, ...e }): Bought => {
    const net = e.paid - (applies.off ? off : 0) - (applies.said ? said : 0);
    const item: Bought = { ...e, cents: net };
    if (off + said) {
      item.was = net + off + said;
      if (!addsUp) item.clear = false;
    }
    if (count_) {
      item.weighed = count_.weighed;
      item.count = count_.weighed ? 1 : count_.n;
      const ratio = net / e.paid;
      item.cents = Math.round(count_.each * ratio);
      if (item.was) item.was = Math.round((item.was / e.paid) * count_.each);
    }
    if (addsUp) item.clear = true;
    if (item.was !== undefined && item.was <= item.cents) delete item.was;
    return item;
  });

  return {
    items,
    subtotal,
    addsUp,
    day: dayIn(
      rows.map((r) => r.text),
      today,
    ),
    top: rows.slice(0, first < 0 ? 12 : Math.min(first, 16)).map((r) => r.text),
  };
}
