const WAYS: Record<string, string> = {
  north: 'N', south: 'S', east: 'E', west: 'W', northeast: 'NE', northwest: 'NW', southeast: 'SE', southwest: 'SW',
  n: 'N', s: 'S', e: 'E', w: 'W', ne: 'NE', nw: 'NW', se: 'SE', sw: 'SW',
};
const ENDINGS: Record<string, string> = {
  street: 'St', avenue: 'Ave', boulevard: 'Blvd', road: 'Rd', drive: 'Dr', lane: 'Ln', highway: 'Hwy', parkway: 'Pkwy', court: 'Ct', place: 'Pl', circle: 'Cir', turnpike: 'Tpke', terrace: 'Ter', square: 'Sq', plaza: 'Plz', expressway: 'Expy', trail: 'Trl',
  st: 'St', str: 'St', ave: 'Ave', av: 'Ave', blvd: 'Blvd', rd: 'Rd', dr: 'Dr', ln: 'Ln', hwy: 'Hwy', pkwy: 'Pkwy', ct: 'Ct', pl: 'Pl', cir: 'Cir', tpke: 'Tpke', ter: 'Ter', sq: 'Sq', plz: 'Plz', expy: 'Expy', trl: 'Trl',
};
const plain = (word: string) => word.toLowerCase().replace(/\.$/, '');
const number = (word: string) => /^\d/.test(word);
const house = (word: string) => /^\d[\dA-Z-]*$/.test(word);

/** "MAIN" and "main" become "Main". Short names in capitals, such as US or NASA, stay. */
function capital(word: string, shouting: boolean): string {
  if (/^\d+(st|nd|rd|th)$/i.test(word)) return word.toLowerCase();
  if (/^(us|sr|fm|cr|nasa)$/i.test(word)) return word.toUpperCase();
  if (/^[A-Z]{5,}$/.test(word) || (shouting && /^[A-Z']{3,}$/.test(word))) return word[0] + word.slice(1).toLowerCase();
  return /^[a-z]/.test(word) && !/^(of|the|and|de|del|la|to|at|on|in)$/.test(word) ? word[0].toUpperCase() + word.slice(1) : word;
}

/**
 * A street the way signs write it: "SOUTH STATE STREET" becomes "S State St".
 * Everybody who adds a store to the map types this a little differently. A
 * house number in front stays.
 */
export function tidyStreet(raw: string): string {
  const text = raw.split(/[;,]/)[0].replace(/\s+(#|(suite|ste|unit)\b).*$/i, '').trim();
  if (!/[a-z]/i.test(text)) return '';
  const words = text.split(/\s+/);
  const shouting = !/[a-z]/.test(text);
  // A leading number is the house's, unless it's the street itself: "700 South".
  const first = house(words[0]) && words.length > 1 && !(words.length === 2 && WAYS[plain(words[1])]) ? 1 : 0;
  const last = words.length - 1;
  const out = words.map((w) => capital(w, shouting));
  if (last - first >= 2 && WAYS[plain(words[first])]) out[first] = WAYS[plain(words[first])];
  if (last > first) {
    const [end, before] = [plain(words[last]), plain(words[last - 1])];
    if (ENDINGS[end]) out[last] = ENDINGS[end];
    else if (WAYS[end] && (number(before) || last - first >= 2)) {
      out[last] = WAYS[end];
      if (last - 1 > first && ENDINGS[before]) out[last - 1] = ENDINGS[before];
    }
  }
  return out.join(' ').slice(0, 48);
}

/** The street without the house number, which says nothing about where a store is. */
export const streetOnly = (street: string) => street.replace(/^\d+[A-Z]?(-\d+)? (?!&|(N|S|E|W|NE|NW|SE|SW)( &|$))/, '');

/** For looking a street up: "south state street" finds "S State St". */
export const streetWords = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s,]+/)
    .map((w) => (WAYS[plain(w)] ?? ENDINGS[plain(w)] ?? plain(w)).toLowerCase())
    .join(' ');

export interface Road {
  name: string;
  kind: string;
  /** Latitude and longitude of its bends. */
  points: [number, number][];
}

/** A small road has to be this much closer than a big one to be the one people know a store by. */
const HANDICAP: Record<string, number> = { trunk: 0, primary: 0, secondary: 0, tertiary: 20, unclassified: 70, residential: 90, living_street: 120 };
const REACH = 300;

/** Meters from a spot to a stretch of road, on a map that is flat enough at this size. */
export function metersTo([lat, lon]: [number, number], [aLat, aLon]: [number, number], [bLat, bLon]: [number, number]): number {
  const shrink = Math.cos((lat * Math.PI) / 180);
  const [px, py] = [(lon - aLon) * shrink, lat - aLat];
  const [dx, dy] = [(bLon - aLon) * shrink, bLat - aLat];
  const along = dx || dy ? Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - dx * along, py - dy * along) * 111195;
}

/** Both halves of a road that is split into "East" and "West" count as one. */
const bare = (name: string) => name.replace(/^(N|S|E|W|NE|NW|SE|SW) (?=\S+ )/, '');

/**
 * Where a store without an address is: "Main St & 2nd Ave" when the road out
 * front meets another one close by, otherwise "near Main St". Empty when no
 * road with a name is in reach.
 */
export function corner(spot: [number, number], roads: Road[]): string {
  const near = new Map<string, { away: number; score: number; bends: Set<string> }>();
  for (const road of roads) {
    const name = tidyStreet(road.name);
    if (!name) continue;
    let away = Infinity;
    for (let i = 1; i < road.points.length; i++) away = Math.min(away, metersTo(spot, road.points[i - 1], road.points[i]));
    if (away > REACH) continue;
    const old = near.get(name) ?? { away: Infinity, score: Infinity, bends: new Set() };
    old.away = Math.min(old.away, away);
    old.score = Math.min(old.score, away + (HANDICAP[road.kind] ?? 120));
    // Roads that meet share the point where they do.
    for (const p of road.points) if (metersTo(spot, p, p) <= REACH) old.bends.add(p.join());
    near.set(name, old);
  }
  const sorted = [...near].sort(([a, x], [b, y]) => x.score - y.score || (a < b ? -1 : 1));
  if (!sorted.length) return '';
  const [front, { bends }] = sorted[0];
  const cross = sorted.find(([name, road]) => bare(name) !== bare(front) && [...road.bends].some((p) => bends.has(p)));
  return cross ? `${front} & ${cross[0]}` : `near ${front}`;
}
