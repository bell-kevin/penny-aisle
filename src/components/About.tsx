import { useRef } from 'react';
import { AD_STATES } from '../engine/adverts.ts';
import type { Area } from '../lib/area.ts';
import { useFacts } from '../lib/area.ts';
import { change, restore, saved, useSaved } from '../lib/saved.ts';
import { adPlace, monthText } from './ItemPage.tsx';

export function About({ area, toast }: { area: Area; toast: (t: string) => void }) {
  const facts = useFacts();
  const s = useSaved();
  const file = useRef<HTMLInputElement>(null);
  const month = Object.values(facts?.averages.US ?? {}).map((x) => x[2]).sort().at(-1);
  const states = area.adRegion === 'US' ? '' : AD_STATES[area.adRegion];
  const places = Object.keys(facts?.about.openPrices.byState ?? {}).slice(0, 4);

  function backUp() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(saved(), null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `penny-aisle-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function bringBack(f: File | undefined) {
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.carts)) throw new Error('not a backup');
      const next = restore(raw);
      change(() => next);
      toast(`Brought back ${next.mine.length === 1 ? '1 price' : `${next.mine.length} prices`} and ${next.carts.length === 1 ? '1 cart' : `${next.carts.length} carts`}`);
    } catch {
      toast("That file isn't a Penny Aisle backup");
    }
  }

  return (
    <main className="about">
      <h1>How prices get here</h1>
      <p>Every price is one that somebody saw in a store, and each tag says who and how long ago. Nothing is made up, and nothing is copied from store websites.</p>
      <dl>
        <dt>You</dt>
        <dd>Prices you add. {s.mine.length ? `You have ${s.mine.length}.` : 'None yet.'} They work right away, even if nobody else near you uses Penny Aisle.</dd>
        <dt>Shoppers</dt>
        <dd>Prices other people chose to share. Anyone can share one, so a price far below normal waits for a second shopper before it can be the cheapest.</dd>
        <dt>Open Prices</dt>
        <dd>
          A public database by Open Food Facts, updated here every day.
          {facts && ` It has ${facts.about.openPrices.inUSA.toLocaleString('en-US')} prices from the US, but most come from a few places (${places.join(', ')}).`}
          {area.state === 'ready' && ` Within ${s.radius} miles of you: ${area.prices.filter((p) => p.from === 'open').length.toLocaleString('en-US')}.`}
        </dd>
        <dt>Usual prices</dt>
        <dd>Official averages from the US Bureau of Labor Statistics{month && `, the latest for ${monthText(month)}`}. They show whether a price is any good. They are not a store's price.</dd>
        <dt>Store ads</dt>
        <dd>
          What supermarkets advertise everyday food for, averaged every week by the US Department of Agriculture.
          {area.adRegion !== 'US' && ` Around you that means ${adPlace(area.adRegion)}${states.length > 2 ? ` (${states.replaceAll(' ', ', ')})` : ''}.`} They show what a good sale looks like. They are not one store's price either.
        </dd>
      </dl>

      <h2>What counts as cheapest</h2>
      <p>One item is compared by unit price, so a half gallon and a gallon compare fairly. A cart is compared by what you'd pay for at least the amount you want.</p>
      <p>A store can only be the cheapest for a cart when it has a current price for everything in it. Otherwise the gaps are filled with guesses and the total says "about". Prices count as current for 90 days, and sales for 14.</p>

      <h2>Your privacy</h2>
      <p>There is no account and no tracking. Your carts, your prices and your location or ZIP code stay in this browser, and a location is rounded to about half a mile. To find prices that shoppers near you shared, the app asks public servers for a whole area, more than 50 miles across.</p>
      <p>A picture of a receipt is read on your phone and never leaves it. Only the items and prices on the list are saved. Your name, your member and card numbers, the cashier and the time of day are never kept. Items that aren't everyday ones stay on your phone, even when you share the rest.</p>
      <p>When you share a price, the store, item, price and day go to public servers (Nostr relays). Those servers can see your internet address, as any website can. Every price gets its own throwaway signature and a blurred time, so nothing in it says which ones came from the same person or the same receipt. Where hardly anybody shares, somebody could still guess. If you scan a barcode that isn't known here, its number is looked up at Open Food Facts.</p>

      <h2>Keep a copy</h2>
      <p>Clearing this site's data in your browser deletes your carts and prices. A backup file brings them back, or moves them to another phone.</p>
      <div className="actions">
        <button type="button" className="button button--quiet" onClick={backUp}>Save a backup</button>
        <button type="button" className="button button--quiet" onClick={() => file.current?.click()}>Bring back a backup</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void bringBack(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      <h2>Credits</h2>
      <p>
        Penny Aisle is free software under the AGPL. <a href="https://github.com/bell-kevin/penny-aisle">See the code</a>. Store locations © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Prices from{' '}
        <a href="https://prices.openfoodfacts.org">Open Prices</a> and <a href="https://world.openfoodfacts.org">Open Food Facts</a>. Both are open data under the <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>, and so are the prices shared here. Pictures: Fluent Emoji by Microsoft. Receipts are read with PaddleOCR's models and ONNX Runtime.
      </p>
    </main>
  );
}
