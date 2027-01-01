import type { AdRegion } from './adverts.ts';
import type { Dim } from './units.ts';

/**
 * One file of the site's data: the stores and prices in a square of one degree
 * by one degree. Rows are arrays to keep the files small on a phone.
 */
export type Region = 'Northeast' | 'Midwest' | 'South' | 'West' | 'US';

/** id, name, latitude, longitude, street (or the corner, for a store without an address), city, ZIP */
export type StoreRow = [id: string, name: string, lat: number, lon: number, street: string, city: string, zip: string];
/** label, barcode, everyday item ('' if none), amount, kind of measure */
export type GoodRow = [label: string, upc: string, item: string, amount: number, dim: Dim];
/** store index, product index, cents, day, deal (0 none, 1 sale, 2 card), regular price or 0 */
export type PriceRow = [store: number, good: number, cents: number, day: number, deal: 0 | 1 | 2, was: number];

export interface AreaFile {
  region: Region;
  /** The region of the weekly store ads, which are not the same ones. */
  ads?: AdRegion;
  stores: StoreRow[];
  goods: GoodRow[];
  prices: PriceRow[];
}

const REGIONS: Record<Exclude<Region, 'US'>, string> = {
  Northeast: 'CT ME MA NH RI VT NJ NY PA',
  Midwest: 'IL IN MI OH WI IA KS MN MO NE ND SD',
  South: 'DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX',
  West: 'AZ CO ID MT NV NM UT WY AK CA HI OR WA',
};

/** The four regions that the Bureau of Labor Statistics uses. */
export function regionOf(state: string): Region {
  for (const [region, states] of Object.entries(REGIONS)) if (states.split(' ').includes(state)) return region as Region;
  return 'US';
}
