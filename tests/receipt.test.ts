import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf } from '../src/engine/prices.ts';
import { joinRows } from '../src/engine/receipt-join.ts';
import { nameKey, sizeIn, stapleFor } from '../src/engine/receipt-names.ts';
import { chainOf, guessStore } from '../src/engine/receipt-store.ts';
import { dayIn, readReceipt } from '../src/engine/receipt.ts';
import type { PrintRow } from '../src/engine/receipt.ts';
import { barcodes, linesOf } from '../src/lib/meaning.ts';

const TODAY = dayOf('2027-01-02');
/** Made-up receipts, laid out the way each chain prints them. */
const print = (text: string): PrintRow[] =>
  text
    .trim()
    .split('\n')
    .map((t) => ({ text: t.trim(), sure: [...t.trim()].map(() => 0.99) }));
const read = (text: string) => readReceipt(print(text), TODAY);
const short = (text: string) => read(text).items.map((i) => `${i.name}=${i.cents}${i.weighed ? '/lb' : ''}${i.count > 1 ? `x${i.count}` : ''}${i.was ? ` was ${i.was}` : ''}${i.clear ? '' : '?'}`);

const COSTCO = `
COSTCO WHOLESALE
Anytown #123
100 W Example Dr
MV Member 111222333444
E 512515 KS ORG EGGS 24 7.99 N
1180000 KS BATH TISS 23.99 Y
0000345678 / 1180000 4.00-Y
E 27003 BANANAS 1.99 N
E 77053 GRND BF 88% 25.42 N
E 384962 KS WHL MLK 2/1G 5.59 N
SUBTOTAL 60.98
TAX 3.11
**** TOTAL 64.09
XXXXXXXXXXXX1234 CHIP Read
AID: A0000000012345
01/02/2027 11:48 123 4 567 89
TOTAL NUMBER OF ITEMS SOLD = 5
INSTANT SAVINGS $ 4.00
OP#: 89 Name: Pat Q
Thank You!
`;

test('Costco: item numbers, and a discount that names its item', () => {
  const r = read(COSTCO);
  assert.equal(r.addsUp, true);
  assert.equal(r.day, TODAY);
  assert.deepEqual(short(COSTCO), ['KS ORG EGGS 24=799', 'KS BATH TISS=1999 was 2399', 'BANANAS=199', 'GRND BF 88%=2542', 'KS WHL MLK 2/1G=559']);
  assert.equal(r.items[1]!.code, '1180000');
});

test('nobody in particular is left in what was read', () => {
  const r = read(COSTCO);
  const all = JSON.stringify(r.items);
  for (const secret of ['111222333444', '1234', '11:48', 'Pat', 'A0000', '123 4 567']) assert.ok(!all.includes(secret), secret);
  // A long number printed inside a name goes too.
  assert.equal(read('CORNER SHOP\nMEMBER CARD 4455667788 MILK 3.49\nSUBTOTAL 3.49').items.some((i) => /\d{6}/.test(i.name)), false);
});

test('a Kroger store: weighed rows before the item, and the price with the card', () => {
  const text = `
SMITH'S
FOOD & DRUG
WT 2.31 lb @ 0.59 /lb
BANANAS 1.36 F
KRO LRG EGGS 3.29 F
2 @ 1.25
KRO SPAGHETTI 2.50 F
SC KRO WHL MLK 2.79 F
PLUS CARD SAVINGS 0.70
TAX 0.30
**** BALANCE 10.24
12/30/26 05:55pm 123 4 56 789
`;
  assert.equal(read(text).addsUp, true);
  assert.equal(read(text).day, dayOf('2026-12-30'));
  assert.deepEqual(short(text), ['BANANAS=59/lb', 'KRO LRG EGGS=329', 'KRO SPAGHETTI=125x2', 'KRO WHL MLK=279 was 349']);
});

test('Walmart: barcodes after the name, weighed rows after the item', () => {
  const text = `
Walmart
ST# 01234 OP# 009012 TE# 12 TR# 03456
GV WHL MLK 1G 007874235186 F 3.12 N
BANANAS 000000004011 KF
2.14 lb @ 1 lb /0.50 1.07 N
GV BUTTER 16Z 007874201234 F 3.68 N
SUBTOTAL 7.87
TAX 1 3.000 % 0.24
TOTAL 8.11
01/01/27 17:32:10
`;
  assert.equal(read(text).addsUp, true);
  assert.deepEqual(short(text), ['GV WHL MLK 1G=312', 'BANANAS=50/lb', 'GV BUTTER 16Z=368']);
  assert.equal(read(text).items[0]!.code, '007874235186');
});

test('WinCo and others: count and price on a row of their own', () => {
  const text = `
WinCo FOODS
GRADE A LG EGGS 2.98
MAC & CHEESE 7.25Z
4 @ .58 2.32
RUSSET POTATOES 10LB 3.48
VOID RUSSET POTATOES 10LB 3.48-
SUBTOTAL 5.30
TOTAL 5.46
`;
  assert.equal(read(text).addsUp, true);
  assert.deepEqual(short(text), ['GRADE A LG EGGS=298', 'MAC & CHEESE 7.25Z=58x4']);
});

test('a price that could be misread is marked, unless everything adds up', () => {
  const rows = print('SHOP\nMILK 1GAL 3.49\nEGGS LRG 12CT 2.99\nSUBTOTAL 9.48');
  rows[1]!.sure.fill(0.3);
  const r = readReceipt(rows, TODAY);
  assert.equal(r.addsUp, false);
  assert.deepEqual(r.items.map((i) => i.clear), [false, true]);
  const good = print('SHOP\nMILK 1GAL 3.49\nEGGS LRG 12CT 2.99\nSUBTOTAL 6.48');
  good[1]!.sure.fill(0.3);
  assert.deepEqual(readReceipt(good, TODAY).items.map((i) => i.clear), [true, true]);
});

test('savings that are only said, and ones with a minus, when nothing adds up', () => {
  assert.deepEqual(short('SHOP\nLRG EGGS 2.99\nCARD SAVINGS 0.50\nBUTTER 4.99\nINSTANT SAVINGS 1.00-\nSUBTOTAL 99.99'), ['LRG EGGS=299 was 349?', 'BUTTER=399 was 499?']);
});

test('a size is no price per pound', () => {
  assert.deepEqual(short('SHOP\nGROUND BEEF 1.35LB 8.76\nBREAD WHEAT 20OZ 2.50\nSUBTOTAL 11.26'), ['GROUND BEEF 1.35LB=876', 'BREAD WHEAT 20OZ=250']);
});

test('the day: never one in the future, whatever the return policy says', () => {
  assert.equal(dayIn(['RETURN BY 03/15/2027', '12/28/2026 10:15'], TODAY), dayOf('2026-12-28'));
  assert.equal(dayIn(['05/12/2026 02:05 PM EXPIRES 08/10/26'], TODAY), dayOf('2026-05-12'));
  assert.equal(dayIn(['DATE.12/28/26'], TODAY), dayOf('2026-12-28'));
  assert.equal(dayIn(['TEL 801-555-0199'], TODAY), null);
});

test('short names', () => {
  const is = (name: string) => {
    const s = stapleFor(name);
    return s ? `${s.id} ${sizeIn(name, s)}` : null;
  };
  assert.equal(is('GV WHL MLK 1G'), 'milk-whole 128');
  assert.equal(is('KRO 2% RD FAT MLK GAL'), 'milk-2 128');
  assert.equal(is('GRND BF 80/20 3LB'), 'ground-beef 48');
  assert.equal(is('GV BUTTER 160Z'), 'butter 16');
  assert.equal(is('KS ORG EGGS 24CT'), 'eggs 24');
  assert.equal(is('KS LG EGGS 24'), 'eggs 24');
  for (const other of ['REESES PB CUPS', 'CHED CHEEZ IT', 'EGG ROLLS', 'APPLE JUICE BOX', 'HONEY NUT CHEER', 'CHOC MILK', 'GIFT CARD', 'NV OH/PB 30C', 'CLIF CRUNCHY PB', 'GV BANANA CH', 'DEVILED EGG', 'BTR CROISSANTS']) assert.equal(stapleFor(other)?.id ?? null, null, other);
});

test('which store: the chain by its name, the one on the corner by its address', () => {
  const at = (id: string, name: string, street: string, zip: string) => ({ id, name, street, city: 'Anytown', zip });
  const stores = [at('a', 'Walmart Supercenter', '1 Main St', '11111'), at('b', 'Walmart Neighborhood Market', '22 Oak St', '11111'), at('c', "Smith's Food & Drug", '333 Elm St', '11112'), at('d', 'Costco Wholesale', '4 Pine Rd', '11113')];
  assert.deepEqual(guessStore(['Walmart', '22 OAK ST'], stores), { store: stores[1], sure: true });
  assert.equal(guessStore(['Walmart', 'Save money. Live better.'], stores).sure, false);
  assert.deepEqual(guessStore(["SMlTH'S", 'FOOD & DRUG'], stores), { store: stores[2], sure: true });
  assert.deepEqual(guessStore(['CORNER SHOP'], stores), { store: null, sure: false });
  assert.equal(chainOf("Smith's Marketplace"), 'smiths');
  const two = [at('x', 'Costco Business Center', '9 Dock Way', '11113'), at('d', 'Costco', '4 Pine Rd', '11113')];
  assert.equal(guessStore(['COSTCO', 'WHOLESALE'], two).store, two[1]);
  assert.deepEqual(guessStore(['COSTCO', '9 DOCK WAY'], two), { store: two[0], sure: true });
});

test('two pictures of a long receipt: what both show counts once', () => {
  const all = ['SHOP', 'MILK 3.49', 'EGGS 2.99', 'BREAD 1.99', 'BUTTER 4.49', 'RICE 2.29', 'SUBTOTAL 15.25'].map((text) => ({ text }));
  assert.deepEqual(joinRows(all.slice(0, 5), all.slice(3)), all);
  assert.deepEqual(joinRows(all.slice(0, 3), all.slice(3)), all);
  // A misread row in the overlap changes nothing.
  assert.equal(joinRows(all.slice(0, 5), [{ text: 'BREAD I.99' }, ...all.slice(4)]).length, all.length);
});

test('what a row means: an answer given before, then the barcode, then the name', () => {
  const normal = () => null;
  const goods = new Map<string, [string, string, string, number]>();
  goods.set('078742351865', ['Whole Milk', '078742351865', 'milk-whole', 128]);
  const items = read(`
Walmart
XQZ THING 007874235186 F 3.12 N
CHEDDAR SHRED 4.98
BANANAS 000000004011 KF
2.14 lb @ 1 lb /0.50 1.07 N
GIFT WRAP 2.00
SUBTOTAL 11.17
`).items;
  const names = { [nameKey('walmart', '', 'CHEDDAR SHRED')]: ['cheddar', 32] as [string, number], [nameKey('walmart', '', 'GIFT WRAP')]: ['', 0] as [string, number] };
  const lines = linesOf(items, 'walmart', names, normal, goods);
  assert.deepEqual(
    lines.map((l) => [l.item, l.amount, l.out]),
    [
      ['milk-whole', 128, false],
      ['cheddar', 32, false],
      ['bananas', 16, false],
      ['', null, true],
    ],
  );
  assert.deepEqual(barcodes('07874235186'), ['078742351865']);
});
