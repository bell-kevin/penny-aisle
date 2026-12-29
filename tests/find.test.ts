import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUPS, STAPLES, STAPLE, STARTER_CARTS } from '../src/engine/catalog.ts';
import { geohash, geohashesNear, miles, tileName, tilesNear } from '../src/engine/geo.ts';
import { matchStaple, productSize } from '../src/engine/match.ts';
import { sizeText } from '../src/engine/units.ts';
import { fullCode, goodCode } from '../src/lib/barcode.ts';
import { findGoods, findStaples, readPrice, splitPrice } from '../src/lib/find.ts';
import { cartFromText, cartToText, restore } from '../src/lib/saved.ts';

test('finds items the way people type them', () => {
  const first = (q: string) => findStaples(q)[0];
  assert.equal(first('egg'), 'eggs');
  assert.equal(first('eggs'), 'eggs');
  assert.equal(first('2% milk'), 'milk-2');
  assert.equal(first('whole milk'), 'milk-whole');
  assert.equal(first('banana'), 'bananas');
  assert.equal(first('hamburger meat'), 'ground-beef');
  assert.equal(first('hamburger'), 'buns');
  assert.ok(findStaples('hamburger').includes('ground-beef'));
  assert.equal(first('tp'), 'toilet-paper');
  assert.equal(first('chicken'), 'chicken-breast');
  assert.equal(first('tomatoe'), 'tomatoes');
  assert.ok(findStaples('milk').length >= 5);
  assert.deepEqual(findStaples('zzz'), []);
  assert.deepEqual(findStaples('  '), []);
});

test('finds single products only when they have a price', () => {
  const goods = new Map([['0111', ['Tillamook Sharp Cheddar', '0111', 'cheddar', 8, 'wt']], ['0222', ['Cabot Cheddar', '0222', 'cheddar', 8, 'wt']]] as [string, [string, string, string, number, 'wt']][]);
  assert.deepEqual(findGoods('cheddar', goods, {}, new Set(['0111'])), ['upc:0111']);
  assert.deepEqual(findGoods('tilla', goods, { 'own:1': { name: 'Tillamook jerky', dim: 'wt', amount: 10 } }, new Set(['0111'])), ['own:1', 'upc:0111']);
});

test('takes a price off the end of what was typed', () => {
  assert.deepEqual(splitPrice('eggs 2.97'), { text: 'eggs', cents: 297 });
  assert.deepEqual(splitPrice('ground beef $5'), { text: 'ground beef', cents: 500 });
  assert.deepEqual(splitPrice('milk 3,49'), { text: 'milk', cents: 349 });
  assert.deepEqual(splitPrice('bananas .59'), { text: 'bananas', cents: 59 });
  assert.deepEqual(splitPrice('2% milk'), { text: '2% milk', cents: null });
  assert.deepEqual(splitPrice('7 up 12'), { text: '7 up 12', cents: null });
});

test('reads typed prices', () => {
  const cases: [string, number | null][] = [['3.49', 349], ['$3.49', 349], ['3,49', 349], ['349', 349], ['1099', 1099], ['5', 500], ['.99', 99], ['0.99', 99], ['3.', 300], ['', null], ['0', null], ['abc', null], ['3.499', null], ['.', null]];
  for (const [text, cents] of cases) assert.equal(readPrice(text), cents, text);
});

test('the item list holds together', () => {
  assert.equal(STAPLE.size, STAPLES.length);
  for (const s of STAPLES) {
    assert.match(s.id, /^[a-z0-9-]+$/);
    assert.ok(GROUPS.includes(s.group));
    assert.ok(s.sizes.length && s.sizes.every((n) => n > 0));
    for (const n of s.sizes) assert.ok(sizeText(n, s.dim));
    if (s.loose) assert.ok(s.sizes.includes(16), `${s.id} needs a price per pound`);
    if (s.tags) assert.ok(!/undefined/.test(s.tags));
  }
  for (const c of STARTER_CARTS) for (const [id] of c.items) assert.ok(STAPLE.has(id), id);
});

test('recognizes barcoded products, and leaves out what only sounds alike', () => {
  const is = (name: string, quantity: string, categories: string[]) => {
    const p = { name, quantity, categories: categories.map((c) => `en:${c}`) };
    return matchStaple(p, productSize(p))?.id ?? null;
  };
  assert.equal(is('Free-Range Large Eggs', '12 eggs', ['chicken-eggs']), 'eggs');
  assert.equal(is('Extra Wide Egg Noodles', '12 oz', ['pastas', 'eggs']), null);
  assert.equal(is('Vitamin D Whole Milk', '1 gal', ['whole-milks', 'milks']), 'milk-whole');
  assert.equal(is('Reduced fat milk', '1/2 gal', ['milks']), 'milk-2');
  assert.equal(is('Whole Milk Chocolate', '3 oz', ['milks']), null);
  assert.equal(is('White corn tortillas', '64 oz', ['breads']), null);
  assert.equal(is('Creamy Peanut Butter', '16 oz', ['peanut-butters']), 'peanut-butter');
  assert.equal(is('Creamy Peanut Butter', '', ['peanut-butters']), null, 'no size, no match');
});

test('checks barcodes', () => {
  assert.equal(goodCode('012345678905'), true);
  assert.equal(goodCode('0861745000010'), true);
  assert.equal(goodCode('012345678901'), false);
  assert.equal(goodCode('12'), false);
  assert.equal(fullCode('012345678905'), '0012345678905');
});

test('places: tiles, geohashes and distance', () => {
  assert.equal(tileName({ lat: 41.9, lon: -87.6 }), 'n41w88');
  assert.equal(geohash({ lat: 57.64911, lon: 10.40744 }, 6), 'u4pruy');
  assert.ok(Math.abs(miles({ lat: 40, lon: -100 }, { lat: 41, lon: -100 }) - 69.1) < 0.3);
  assert.deepEqual(tilesNear({ lat: 40.5, lon: -99.5 }, 10), ['n40w100']);
  assert.equal(tilesNear({ lat: 40.01, lon: -99.99 }, 10).length, 4);
  // Every point within reach has to be in one of the cells that are asked for.
  for (const lat of [21, 40, 61]) {
    const home = { lat, lon: -100.123 };
    const cells = new Set(geohashesNear(home, 25));
    for (let a = 0; a < 360; a += 7) {
      const p = { lat: lat + (24 / 69) * Math.sin(a), lon: home.lon + (24 / (69 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a) };
      assert.ok(cells.has(geohash(p)), `${lat} ${a}`);
    }
  }
});

test('carts travel in a link, and only as items', () => {
  const cart = { id: 'x', name: 'Taco night ~ & #1', lines: [{ item: 'eggs', need: 12 }, { item: 'upc:0861745000010', need: 1 }, { item: 'own:secret', need: 1 }] };
  const back = cartFromText(cartToText({ ...cart, name: 'Taco & #1' }));
  assert.deepEqual(back, { name: 'Taco & #1', lines: cart.lines.slice(0, 2) });
  for (const bad of ['', '%', 'x', 'x~nope*1', 'x~eggs*-5', 'x~eggs*NaN']) assert.equal(cartFromText(bad), null, bad);
});

test('a damaged save still opens', () => {
  for (const raw of [null, 5, 'x', [], {}, { carts: 'no', mine: [null, 3, { store: 1 }], items: { a: 1, 'own:b': null }, place: { lat: 'x' } }]) {
    const s = restore(raw);
    assert.equal(s.carts.length, 1);
    assert.deepEqual([s.mine, s.items, s.place], [[], {}, null]);
  }
});
