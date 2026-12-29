import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corner, streetOnly, streetWords, tidyStreet } from '../src/engine/street.ts';
import type { Road } from '../src/engine/street.ts';

test('writes streets the way signs do', () => {
  for (const [raw, tidy] of [
    ['120 South Market Street', '120 S Market St'],
    ['88 S. Market Street', '88 S Market St'],
    ['9 N Market Avenue', '9 N Market Ave'],
    ['12 EAST 400 NORTH', '12 E 400 N'],
    ['31 East 400 NORTH', '31 E 400 N'],
    ['400 North', '400 N'],
    ['West Street', 'West St'],
    ['12520 MAIN STREET', '12520 Main St'],
    ['2319 60th ave', '2319 60th Ave'],
    ['4614 East NASA Parkway', '4614 E NASA Pkwy'],
    ['96076 LOFTON SQUARE Court', '96076 Lofton Square Ct'],
    ['Peachtree Road Northwest', 'Peachtree Rd NW'],
    ['Avenue of the Americas', 'Avenue of the Americas'],
    ['5 Harbor Road, Unit 7', '5 Harbor Rd'],
    ['5 Harbor Road Ste 12;Harbor Road', '5 Harbor Rd'],
    ['514 us 27', '514 US 27'],
    ['  ', ''],
  ])
    assert.equal(tidyStreet(raw), tidy, raw);
});

test('leaves out the house number, and never a numbered street', () => {
  for (const [street, only] of [
    ['120 S Market St', 'S Market St'],
    ['12 E 400 N', 'E 400 N'],
    ['400 N', '400 N'],
    ['400 N & Main St', '400 N & Main St'],
    ['12 400 N', '400 N'],
    ['5th Ave', '5th Ave'],
    ['near Main St', 'near Main St'],
    ['1201 Broadway', 'Broadway'],
  ])
    assert.equal(streetOnly(street), only, street);
});

test('a street is found however it is typed', () => {
  assert.ok(streetWords("Food Barn S Market St").includes(streetWords('south market')));
  assert.ok(streetWords("Food Barn S Market St").includes(streetWords('Market Street')));
  assert.ok(streetWords("Food Barn").includes(streetWords('barn')));
});

test('names the corner, or the road out front', () => {
  const main: Road = { name: 'Main Street', kind: 'primary', points: [[40, -90.01], [40, -90], [40, -89.99]] };
  const second: Road = { name: '2nd Avenue', kind: 'residential', points: [[40.01, -90], [40, -90], [39.99, -90]] };
  const back: Road = { name: 'Quiet Lane', kind: 'residential', points: [[40.001, -90.01], [40.001, -89.99]] };
  const spot: [number, number] = [40.0008, -90.0005];
  assert.equal(corner(spot, [back, second, main]), 'Main St & 2nd Ave');
  // Two roads that are both close but never meet are no corner.
  assert.equal(corner(spot, [back, main]), 'near Main St');
  assert.equal(corner(spot, [main, { ...main, name: 'East Main Street' }]), 'near E Main St');
  assert.equal(corner([41, -90], [main, second]), '');
});
