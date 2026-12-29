import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSize, sizeText, unitMoney } from '../src/engine/units.ts';

test('reads the sizes printed on packages', () => {
  const cases: [string, number, string][] = [
    ['12 oz', 12, 'wt'], ['1 lb', 16, 'wt'], ['1 gal', 128, 'vol'], ['½ gal', 64, 'vol'], ['half gallon', 64, 'vol'], ['0.5 gal', 64, 'vol'],
    ['1/2 gallon', 64, 'vol'], ['1 1/2 lb', 24, 'wt'], ['6 x 12 fl oz', 72, 'vol'], ['12 pk 12 fl oz', 144, 'vol'], ['1 dozen', 12, 'ct'], ['18 ct', 18, 'ct'],
    ['453 g', 16, 'wt'], ['473 ml', 16, 'vol'], ['2 L', 67.6, 'vol'], ['2.27 kg', 80, 'wt'], ['20 oz (1 lb 4 oz) 566 g', 20, 'wt'], ['12 eggs', 12, 'ct'], ['32FLOZ', 32, 'vol'],
    ['16 FZ', 16, 'vol'], ['10LB', 160, 'wt'], ['gallon', 128, 'vol'], ['a dozen', 12, 'ct'],
  ];
  for (const [text, amount, dim] of cases) {
    const s = readSize(text);
    assert.ok(s, text);
    assert.equal(s.dim, dim, text);
    assert.ok(Math.abs(s.amount - amount) < 0.11, `${text}: ${s.amount}`);
  }
  for (const text of ['', 'eggs', '2% milk', 'organic', '0 oz', '99999 lb']) assert.equal(readSize(text), null, text);
});

test('writes sizes the way a shopper says them', () => {
  assert.equal(sizeText(128, 'vol'), '1 gal');
  assert.equal(sizeText(64, 'vol'), '½ gal');
  assert.equal(sizeText(192, 'vol'), '1.5 gal');
  assert.equal(sizeText(67.6, 'vol'), '2 L');
  assert.equal(sizeText(16, 'wt'), '1 lb');
  assert.equal(sizeText(80, 'wt'), '5 lb');
  assert.equal(sizeText(20, 'wt'), '20 oz');
  assert.equal(sizeText(12, 'ct'), '12 ct');
});

test('shows small unit prices in cents', () => {
  assert.equal(unitMoney(24.94), '24.9¢');
  assert.equal(unitMoney(3.456), '3.46¢');
  assert.equal(unitMoney(349), '$3.49');
});
