import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adRegionOf, agreement, averageAds, lastDay, packAmount, readReport, readWords } from '../src/engine/adverts.ts';
import type { AdRow } from '../src/engine/adverts.ts';

/** Words at their places, the way pdftotext writes them: each line is its height, then "x:word" for each word. */
function page(...lines: [y: number, words: string][]): string {
  const word = (y: number, w: string) => {
    const [, x, text] = /^(\d+):(.*)$/.exec(w)!;
    const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<word xMin="${x}" yMin="${y}" xMax="${Number(x) + text.length * 4.3}" yMax="${y + 10}">${safe}</word>`;
  };
  return `<page width="612" height="792">\n${lines.flatMap(([y, words]) => words.split(' ').map((w) => word(y, w))).join('\n')}\n</page>\n`;
}

const MEAT_ALL = '9:Section 63:Price 85:Unit 114:Item 250:Environment 315:Condition 369:Stores 404:Wtd 424:Avg 448:Stores 484:Wtd 503:Avg 528:Stores 563:Wtd 582:Avg';
const MEAT = '9:Section 63:Quality 106:Price 128:Unit 157:Item 337:Environment 402:Condition 456:Stores 499:Price 521:Range 563:Wtd 582:Avg';
const chicken =
  page([87, '9:ending 40:during 70:the 90:period 120:of 140:12/26/2026 200:to 215:1/7/2027']) +
  page(
    [21, '90:Weekly 130:Report 468:Page 494:2'],
    [82, MEAT_ALL],
    [97, '9:Parts 63:Per 79:lb 114:Breast, 142:Boneless/Skinless, 213:Value 250:Conventional 315:Fresh 374:1,700 412:2.45 453:1,200 492:2.90 532:900 582:3.10'],
    [113, '114:Thighs, 142:Thin- 250:Conventional 315:Fresh 377:80 412:1.50'],
    [125, '114:Sliced, 142:Value'],
    // Only last year's: not this week.
    [141, '114:Wings, 142:Value 250:Conventional 315:Fresh 532:110 582:2.68'],
  ) +
  page(
    [21, '90:Weekly 130:Report 468:Page 494:3'],
    [60, '9:SOUTHWEST 60:REGION 95:(AZ, 115:CA, 130:NV, 150:UT)'],
    [70, '9:Total 31:Outlets 140:3,951'],
    [82, MEAT],
    [97, '9:Parts 106:Per 122:lb 157:Breast, 185:Boneless/Skinless, 256:Value 337:Conventional 402:Fresh 458:1500 501:1.99 520:- 526:3.99 571:2.55'],
    [113, '157:Thighs, 185:Thin- 337:Conventional 402:Fresh 463:80 501:1.50 520:- 526:1.50 571:1.50'],
    [125, '157:Sliced, 185:Value'],
    [160, '9:NORTHWEST 60:REGION 95:(ID, 115:MT, 130:OR, 150:WA, 173:WY)'],
  ) +
  page(
    [21, '90:Weekly 130:Report 468:Page 494:4'],
    [82, MEAT],
    [97, '9:Parts 106:Per 122:lb 157:Breast, 185:Boneless/Skinless, 256:Value 337:Conventional 402:Fresh 460:200 501:1.70 520:- 526:1.70 571:1.70'],
  );

test('reads a meat report by where the words stand', () => {
  const pages = readWords(chicken);
  assert.equal(lastDay(pages), '2027-01-07');
  const rows = readReport('chicken', pages);
  assert.deepEqual(
    rows.map((r) => [r.region, r.name, r.pack, r.ads, r.low, r.high, r.avg]),
    [
      ['US', 'Breast, Boneless/Skinless, Value', 'Per lb', 1700, 2.45, 2.45, 2.45],
      ['US', 'Thighs, Thin-Sliced, Value', 'Per lb', 80, 1.5, 1.5, 1.5],
      ['Southwest', 'Breast, Boneless/Skinless, Value', 'Per lb', 1500, 1.99, 3.99, 2.55],
      ['Southwest', 'Thighs, Thin-Sliced, Value', 'Per lb', 80, 1.5, 1.5, 1.5],
      ['Northwest', 'Breast, Boneless/Skinless, Value', 'Per lb', 200, 1.7, 1.7, 1.7],
    ],
  );
  assert.equal(agreement(rows), 1);
});

test('notices when the regions do not add up to the country', () => {
  const rows = readReport('chicken', readWords(chicken.replace('>2.55<', '>3.55<')));
  assert.equal(agreement(rows), 0.5);
  assert.equal(agreement([]), 0);
});

const THREE = '28:Commodity 97:Variety 164:Unit 222:Price 257:Number 288:Wtd 316:% 351:Price 387:Number 417:Wtd 445:% 481:Price 517:Number 547:Wtd 575:%';
const produce =
  page(
    [45, '193:REGIONAL 260:CONVENTIONAL 359:DETAILS'],
    [62, '223:SOUTH 253:CENTRAL 294:U.S. 361:SOUTHWEST 415:U.S. 491:NORTHWEST 544:U.S.'],
    [78, THREE],
    [84, '220:Range 266:of 288:Avg 308:Marked 349:Range 395:of'],
    [105, '20:FRUIT'],
    [119, '19:Apples 80:Gala 141:3 148:lb 156:bag 209:1.99 227:- 232:4.99 261:422 285:2.32 339:2.29 357:- 362:5.00 391:305 415:3.59 320:25'],
    [132, '19:Avocados 80:Hass-Marked 141:4 148:count 170:mesh 350:3.99 391:223 415:3.99'],
    [141, '80:Large 141:bags'],
    [156, '19:VEGETABLES'],
  ) +
  // The next page goes on without headings.
  page([16, '30:Friday 388:Page 415:18'], [49, '19:Bananas 141:per 155:lb 221:0.55 264:99 285:0.55 339:0.49 357:- 362:0.79 389:1,542 415:0.58']) +
  page([45, '211:REGIONAL 278:ORGANIC 338:DETAILS'], [66, '223:SOUTH 253:CENTRAL 294:U.S. 361:SOUTHWEST 415:U.S. 491:NORTHWEST 544:U.S.'], [81, THREE], [109, '19:Bananas 141:per 155:lb 350:0.89 391:300 415:0.89']);

test('reads three regions side by side, and keeps organic apart', () => {
  const rows = readReport('produce', readWords(produce));
  assert.deepEqual(
    rows.map((r) => [r.region, r.organic, r.name, r.pack, r.ads, r.low, r.high, r.avg]),
    [
      ['South Central', false, 'Apples Gala', '3 lb bag', 422, 1.99, 4.99, 2.32],
      ['Southwest', false, 'Apples Gala', '3 lb bag', 305, 2.29, 5, 3.59],
      ['Southwest', false, 'Avocados Hass-Marked Large', '4 count mesh bags', 223, 3.99, 3.99, 3.99],
      ['South Central', false, 'Bananas', 'per lb', 99, 0.55, 0.55, 0.55],
      ['Southwest', false, 'Bananas', 'per lb', 1542, 0.49, 0.79, 0.58],
      ['Southwest', true, 'Bananas', 'per lb', 300, 0.89, 0.89, 0.89],
    ],
  );
  const ads = averageAds(rows, '2027-01-07', (item) => (item === 'avocados' ? { dim: 'ct', amount: 1 } : { dim: 'wt', amount: 16 }));
  assert.deepEqual(ads.Southwest, { bananas: [58, 16, 49, 79, 1542, '2027-01-07'], apples: [119.7, 16, 76.3, 166.7, 305, '2027-01-07'], avocados: [99.8, 1, 99.8, 99.8, 223, '2027-01-07'] });
  assert.equal(ads.US!.bananas[4], 1641);
  assert.equal(ads.Northwest, undefined);
});

test('a number under the wrong heading, or an average outside its range, is left out', () => {
  const bad = (line: string) => readReport('produce', readWords(page([62, '223:SOUTH 253:CENTRAL 294:U.S. 361:SOUTHWEST 415:U.S. 491:NORTHWEST 544:U.S.'], [78, THREE], [119, line])));
  assert.equal(bad('19:Limes 141:each 350:0.50 391:2.50 415:0.50').length, 0);
  assert.equal(bad('19:Limes 141:each 350:0.50 391:250 415:5.00').length, 0);
  assert.equal(bad('19:Limes 141:each 350:0.50 391:250 415:0.50').length, 1);
});

test('takes only exact sizes', () => {
  const row = (pack: string, over: Partial<AdRow> = {}): AdRow => ({ report: 'produce', region: 'US', organic: false, name: '', pack, kept: '', state: '', ads: 1, low: 1, high: 1, avg: 1, ...over });
  assert.equal(packAmount(row('per lb'), 'wt'), 16);
  assert.equal(packAmount(row('5 lb film bag'), 'wt'), 80);
  assert.equal(packAmount(row('18 oz package'), 'wt'), 18);
  assert.equal(packAmount(row('6-8 oz Block'), 'wt'), null);
  assert.equal(packAmount(row('1 pint (11-12 oz cntr w/ lid)'), 'wt'), null);
  assert.equal(packAmount(row('each'), 'ct'), 1);
  assert.equal(packAmount(row('4 count mesh bags'), 'ct'), 4);
  assert.equal(packAmount(row('per sleeve'), 'ct'), null);
  assert.equal(packAmount(row('64 oz (1/2 gallon)'), 'vol'), 64);
  assert.equal(packAmount(row('Half Gallon'), 'vol'), 64);
  assert.equal(packAmount(row('Per Carton', { report: 'eggs', name: 'Large White, 18' }), 'ct'), 18);
});

test('knows which region a state is in', () => {
  assert.equal(adRegionOf('UT'), 'Southwest');
  assert.equal(adRegionOf('CO'), 'South Central');
  assert.equal(adRegionOf('DC'), 'US');
});
