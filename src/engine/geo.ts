export interface Point {
  lat: number;
  lon: number;
}

const RAD = Math.PI / 180;

/** Miles between two points, as the crow flies. */
export function miles(a: Point, b: Point): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 7917.5 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The data is cut into one file per degree of latitude and longitude, named after its south-west corner. */
export function tileName(p: Point): string {
  const lat = Math.floor(p.lat);
  const lon = Math.floor(p.lon);
  return `${lat < 0 ? 's' : 'n'}${Math.abs(lat)}${lon < 0 ? 'w' : 'e'}${Math.abs(lon)}`;
}

/** Every point on a small grid around a place, so that each tile or cell in reach is touched. */
function around(p: Point, radius: number, stepLat: number, stepLon: number): Point[] {
  const dLat = radius / 69;
  const dLon = radius / (69 * Math.max(0.2, Math.cos(p.lat * RAD)));
  const out: Point[] = [];
  const nLat = Math.max(1, Math.ceil((2 * dLat) / stepLat));
  const nLon = Math.max(1, Math.ceil((2 * dLon) / stepLon));
  for (let i = 0; i <= nLat; i++)
    for (let j = 0; j <= nLon; j++) out.push({ lat: p.lat - dLat + (2 * dLat * i) / nLat, lon: p.lon - dLon + (2 * dLon * j) / nLon });
  return out;
}

export function tilesNear(p: Point, radius: number): string[] {
  return [...new Set(around(p, radius, 1, 1).map(tileName))];
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** The standard geohash. Four letters is an area of roughly 24 by 12 miles. */
export function geohash(p: Point, length = 4): string {
  let [south, north, west, east] = [-90, 90, -180, 180];
  let out = '';
  let bits = 0;
  let value = 0;
  let even = true;
  while (out.length < length) {
    if (even) {
      const mid = (west + east) / 2;
      if (p.lon >= mid) [value, west] = [value * 2 + 1, mid];
      else [value, east] = [value * 2, mid];
    } else {
      const mid = (south + north) / 2;
      if (p.lat >= mid) [value, south] = [value * 2 + 1, mid];
      else [value, north] = [value * 2, mid];
    }
    even = !even;
    if (++bits === 5) {
      out += BASE32[value];
      bits = 0;
      value = 0;
    }
  }
  return out;
}

export function geohashesNear(p: Point, radius: number): string[] {
  return [...new Set(around(p, radius, 0.17, 0.35).map((q) => geohash(q)))];
}
