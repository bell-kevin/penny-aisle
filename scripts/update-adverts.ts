/**
 * Writes data/adverts.json: what supermarkets advertise everyday items for,
 * averaged by region, from the weekly retail reports of the US Department of
 * Agriculture (public domain). They are PDF files, new every week.
 *
 *   node scripts/update-adverts.ts [folder]
 *
 * Needs the "pdftotext" command (the package poppler-utils).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agreement, averageAds, itemsIn, lastDay, readReport, readWords } from '../src/engine/adverts.ts';
import type { AdRegion, Adverts, Report } from '../src/engine/adverts.ts';
import { STAPLE } from '../src/engine/catalog.ts';
import { PER } from '../src/engine/units.ts';

const OUT = process.argv[2] ?? 'data';
const FILE = join(OUT, 'adverts.json');
const REPORTS: Record<Report, string> = { beef: 'ams_3228', pork: 'ams_2868', chicken: 'ams_2756', turkey: 'ams_2867', eggs: 'ams_2757', dairy: 'dybretail', produce: 'fvwretail' };

/** What an item's price is given for: a pound, a gallon, a dozen, or the usual package where the unit is an ounce. */
function about(item: string) {
  const s = STAPLE.get(item)!;
  return { dim: s.dim, amount: s.per === 'oz' || s.per === 'floz' ? s.sizes[0] : PER[s.per].amount };
}

const adverts: Adverts = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const averages: Record<string, Record<string, [number, number, string]>> = existsSync(join(OUT, 'averages.json')) ? JSON.parse(readFileSync(join(OUT, 'averages.json'), 'utf8')) : {};
const folder = mkdtempSync(join(tmpdir(), 'adverts-'));
const failed: string[] = [];

for (const [report, name] of Object.entries(REPORTS) as [Report, string][]) {
  try {
    const res = await fetch(`https://www.ams.usda.gov/mnreports/${name}.pdf`, { headers: { 'User-Agent': 'penny-aisle/1.0' }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const [pdf, html] = [join(folder, `${name}.pdf`), join(folder, `${name}.html`)];
    writeFileSync(pdf, Buffer.from(await res.arrayBuffer()));
    execFileSync('pdftotext', ['-bbox', pdf, html], { timeout: 60000 });
    const pages = readWords(readFileSync(html, 'utf8'));
    const until = lastDay(pages);
    if (!until) throw new Error('has no dates where they used to be');
    const rows = readReport(report, pages);
    const right = agreement(rows);
    // A changed layout must not turn into wrong prices. Better none than that.
    if (right < 0.95) throw new Error(`reads wrong: only ${Math.round(right * 100)}% of its lines add up`);
    const fresh = averageAds(rows, until, about);
    for (const items of Object.values(adverts)) for (const item of itemsIn(report)) delete items[item];
    let n = 0;
    for (const [region, items] of Object.entries(fresh) as [AdRegion, NonNullable<Adverts[AdRegion]>][]) {
      for (const [item, ad] of Object.entries(items)) {
        const usual = averages.US?.[item];
        const rate = usual ? ad[0] / ad[1] / (usual[0] / usual[1]) : 1;
        if (rate < 0.2 || rate > 4) console.warn(`${item} in ${region} looks wrong, left out: ${ad.join(' ')}`);
        else {
          (adverts[region] ??= {})[item] = ad;
          n++;
        }
      }
    }
    console.log(`${report}: to ${until}, ${rows.length} lines, ${n} averages`);
  } catch (e) {
    failed.push(report);
    console.error(`${report} (${name}):`, e instanceof Error ? e.message : e);
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(FILE, JSON.stringify(adverts, null, 1) + '\n');
for (const [region, items] of Object.entries(adverts)) console.log(region, Object.keys(items).length, 'items');
// The ones that didn't load keep last week's prices, which say which week they are from.
if (failed.length) {
  console.error('No new report for', failed.join(', '));
  process.exitCode = 1;
}
