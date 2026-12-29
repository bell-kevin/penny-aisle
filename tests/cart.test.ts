import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareCart, compareItem } from '../src/engine/cart.ts';
import type { Line } from '../src/engine/cart.ts';
import { buy, cheapestBuy, looksOff, newest } from '../src/engine/prices.ts';
import type { Price } from '../src/engine/prices.ts';

const NOW = 20000;
const price = (store: string, item: string, cents: number, amount: number, more: Partial<Price> = {}): Price => ({ store, item, cents, amount, day: NOW - 1, from: 'me', ...more });
/** What the official average would say, per base unit. */
const normal = (item: string) => ({ eggs: 300 / 12, 'milk-2': 400 / 128, butter: 480 / 16 })[item] ?? null;
const none = () => null;

const cart: Line[] = [
  { item: 'eggs', need: 12 },
  { item: 'milk-2', need: 128 },
  { item: 'butter', need: 16 },
];

test('a store with every price beats a cheaper-looking one with gaps', () => {
  const prices = [
    price('A', 'eggs', 300, 12), price('A', 'milk-2', 400, 128), price('A', 'butter', 500, 16),
    price('B', 'eggs', 320, 12), price('B', 'milk-2', 420, 128), price('B', 'butter', 520, 16),
    price('C', 'eggs', 100, 12),
  ];
  const r = compareCart(cart, prices, NOW, normal);
  assert.equal(r.winner?.store, 'A');
  assert.equal(r.winner?.total, 1200);
  assert.equal(r.saves, 60);
  assert.deepEqual(r.stores.map((s) => s.store), ['A', 'B', 'C']);
  const c = r.stores[2];
  assert.equal(c.full, false);
  assert.equal(c.guesses, 2);
  // Its gaps are filled in, so its total can't look tiny.
  assert.equal(c.total, 100 + 410 + 510);
});

test('nobody wins while a cart has gaps everywhere, or only one store is complete', () => {
  const gaps = compareCart(cart, [price('A', 'eggs', 300, 12), price('B', 'milk-2', 400, 128)], NOW, normal);
  assert.equal(gaps.winner, null);
  assert.deepEqual(gaps.unknown.map((l) => l.item), ['butter']);
  const alone = compareCart(cart.slice(0, 1), [price('A', 'eggs', 300, 12)], NOW, normal);
  assert.equal(alone.stores.length, 1);
  assert.equal(alone.winner, null);
});

test('without anything to guess from, a gap is called missing', () => {
  const r = compareCart(cart, [price('A', 'eggs', 300, 12), price('A', 'milk-2', 400, 128), price('B', 'eggs', 200, 12)], NOW, none);
  const b = r.stores.find((s) => s.store === 'B')!;
  assert.equal(b.missing, 1);
  assert.equal(b.total, 200);
  assert.equal(r.winner, null);
});

test('prices over 90 days old only count as guesses', () => {
  const old = { day: NOW - 91 };
  const prices = [price('A', 'eggs', 300, 12), price('B', 'eggs', 310, 12), price('C', 'eggs', 100, 12, old)];
  const r = compareCart(cart.slice(0, 1), prices, NOW, normal);
  assert.equal(r.winner?.store, 'A');
  assert.equal(r.stores.find((s) => s.store === 'C'), undefined, 'a store with nothing current is not listed');
});

test('sizes compare: two half gallons for a gallon, and a big pack costs what it costs', () => {
  assert.deepEqual(buy(price('A', 'milk-2', 250, 64), 128), { price: price('A', 'milk-2', 250, 64), packs: 2, cents: 500 });
  assert.equal(buy(price('A', 'milk-2', 250, 63.9), 64).packs, 1);
  assert.equal(cheapestBuy([price('A', 'milk-2', 250, 64), price('A', 'milk-2', 420, 128)], 128)?.cents, 420);
  assert.equal(cheapestBuy([price('A', 'milk-2', 250, 64), price('A', 'milk-2', 420, 128)], 64)?.cents, 250);
  assert.equal(buy(price('A', 'eggs', 1099, 60), 12).cents, 1099);
});

test('food sold by weight costs exactly the weight wanted', () => {
  assert.deepEqual([buy(price('A', 'bananas', 59, 16), 40).cents, buy(price('A', 'bananas', 59, 16), 40).packs], [148, null]);
  // A barcoded bag is a bag, not loose.
  assert.equal(buy(price('A', 'bananas', 199, 48, { upc: '0123456789012' }), 60).packs, 2);
});

test('one item: ordered by unit price, old prices last', () => {
  const offers = compareItem('eggs', 12, [price('A', 'eggs', 300, 12), price('B', 'eggs', 1000, 60), price('C', 'eggs', 90, 12, { day: NOW - 200 })], NOW, normal);
  assert.deepEqual(offers.map((o) => [o.store, o.current]), [['B', true], ['A', true], ['C', false]]);
});

test('an exact product counts for itself and for its everyday item', () => {
  const p = price('A', 'eggs', 700, 12, { upc: '0861745000010' });
  assert.equal(compareItem('eggs', 12, [p], NOW, normal).length, 1);
  assert.equal(compareItem('upc:0861745000010', 12, [p], NOW, normal).length, 1);
  assert.equal(compareItem('upc:0861745000011', 12, [p], NOW, normal).length, 0);
  const r = compareCart([{ item: 'upc:0861745000010', need: 12 }], [p, price('B', 'eggs', 200, 12)], NOW, normal);
  assert.deepEqual(r.stores.map((s) => s.store), ['A']);
});

test("a lone stranger's price far below normal can't win until a second shopper agrees", () => {
  const cheap = price('C', 'eggs', 100, 12, { from: 'shopper' });
  assert.equal(looksOff(cheap, normal('eggs')), true);
  assert.equal(looksOff({ ...cheap, agree: 2 }, normal('eggs')), false);
  assert.equal(looksOff({ ...cheap, from: 'me' }, normal('eggs')), false);
  const honest = [price('A', 'eggs', 300, 12), price('B', 'eggs', 310, 12)];
  assert.equal(compareCart(cart.slice(0, 1), [...honest, cheap], NOW, normal).winner?.store, 'A');
  assert.equal(compareItem('eggs', 12, [...honest, cheap], NOW, normal).at(-1)?.store, 'C');
  assert.equal(compareCart(cart.slice(0, 1), [...honest, { ...cheap, agree: 2 }], NOW, normal).winner?.store, 'C');
});

test('two stops only come up when they are worth it', () => {
  const both = (b: number) => [price('A', 'eggs', 300, 12), price('A', 'butter', 900, 16), price('B', 'eggs', 700, 12), price('B', 'butter', b, 16)];
  const lines = [cart[0], cart[2]];
  const r = compareCart(lines, both(500), NOW, normal);
  assert.deepEqual([r.winner?.total, r.split?.total, r.split?.saves], [1200, 800, 400]);
  assert.equal(compareCart(lines, both(750), NOW, normal).split, null);
  // When no store has everything, two together can.
  const halves = compareCart(lines, [price('A', 'eggs', 300, 12), price('B', 'butter', 500, 16)], NOW, normal);
  assert.deepEqual([halves.winner, halves.split?.total, halves.split?.saves], [null, 800, null]);
});

test('the newest price for a thing replaces older ones, and agreeing shoppers add up', () => {
  const list = newest([price('A', 'eggs', 300, 12, { day: NOW - 30 }), price('A', 'eggs', 350, 12, { day: NOW - 2, from: 'shopper' }), price('A', 'eggs', 350, 12, { day: NOW - 1, from: 'shopper' })], NOW);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].cents, list[0].day, list[0].agree], [350, NOW - 1, 2]);
});

test('a sale ends after two weeks: back to the regular price, or nothing', () => {
  const sale = price('A', 'eggs', 199, 12, { deal: 'sale', day: NOW - 20 });
  assert.equal(newest([sale], NOW).length, 0);
  const [back] = newest([{ ...sale, was: 349 }], NOW);
  assert.deepEqual([back.cents, back.deal], [349, undefined]);
  assert.equal(newest([{ ...sale, day: NOW - 5 }], NOW)[0].cents, 199);
  assert.equal(newest([price('A', 'eggs', 199, 12, { day: NOW - 400 })], NOW).length, 0);
});
