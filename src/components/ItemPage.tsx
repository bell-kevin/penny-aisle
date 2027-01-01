import { useEffect, useState } from 'react';
import type { AdRegion } from '../engine/adverts.ts';
import { compareItem } from '../engine/cart.ts';
import { PER, sizeText, unitMoney } from '../engine/units.ts';
import type { Area } from '../lib/area.ts';
import { lookUp } from '../lib/barcode.ts';
import { activeCart, change, setNeed, useSaved } from '../lib/saved.ts';
import { forget } from '../lib/share.ts';
import { Food, Glyph, ShelfTag, Stepper } from './bits.tsx';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthText = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
/** "2027-01-07" as "January 7". */
const dayText = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}`;

/** "the Southwest", "the South Central states", and plain "Alaska". */
export const adPlace = (r: AdRegion) => (r === 'Alaska' || r === 'Hawaii' ? r : r === 'South Central' ? 'the South Central states' : `the ${r}`);

export function ItemPage({ id, area }: { id: string; area: Area }) {
  const s = useSaved();
  const known = area.goods.has(id.replace(/^upc:/, '')) || !id.startsWith('upc:') || id in s.items;
  const [asked, setAsked] = useState(false);
  const info = area.item(id);
  const line = activeCart(s).lines.find((l) => l.item === id);
  const step = info.sizes[0];
  const offers = compareItem(id, step, area.prices, area.now, area.normal);
  const current = offers.filter((o) => o.current && !o.off);
  const rest = offers.filter((o) => !o.current || o.off);
  const usual = area.average(id);
  const advert = area.advert(id);
  const per = PER[info.per];
  const rate = (cents: number, amount: number) => unitMoney((cents / amount) * per.amount);
  const each = info.per === 'each' ? 'each' : `per ${per.label}`;

  // A scanned barcode nobody has priced here yet: Open Food Facts may know its name.
  useEffect(() => {
    if (known || asked) return;
    lookUp(id.slice(4)).then((item) => {
      if (item) change((x) => ({ items: { ...x.items, [id]: item } }));
      setAsked(true);
    });
  }, [known, asked, id]);

  const of = s.items[id]?.item ?? area.goods.get(id.slice(4))?.[2];
  const saving = current.length > 1 ? current[current.length - 1].price.cents / current[current.length - 1].price.amount - current[0].price.cents / current[0].price.amount : 0;

  return (
    <main>
      <header className="item">
        <Food icon={info.icon} />
        <div>
          <h1>{info.name}</h1>
          {!info.staple && info.sizes[0] > 1 && <p>{sizeText(info.sizes[0], info.dim)}</p>}
          {of && (
            <a href={`#item/${of}`}>
              Compare with any {area.item(of).name.toLowerCase()}
            </a>
          )}
        </div>
      </header>

      {current.length > 0 && (
        <section>
          <h2>
            {current.length === 1 ? 'One store has a price' : `Cheapest of ${current.length} stores`}
            {saving * per.amount >= 1 && <small>{unitMoney(saving * per.amount)} less {info.per === 'each' ? 'each' : `per ${per.label}`} than the most expensive</small>}
          </h2>
          <ul className="tags">
            {current.map((o, i) => (
              <ShelfTag key={o.store} offer={o} info={info} store={area.store(o.store)} now={area.now} best={i === 0 && current.length > 1} onRemove={mineAt(o.price)} />
            ))}
          </ul>
        </section>
      )}
      {!current.length && (
        <div className="empty">
          <p>{s.place ? 'No store near you has a current price for this yet.' : 'Set your location to see prices near you.'}</p>
        </div>
      )}

      {usual && (
        <p className="usual">
          <strong>
            {rate(usual.cents, usual.amount)} {each}
          </strong>{' '}
          is the usual price {usual.where === 'US' ? 'across the US' : `in the ${usual.where}`}, an official average for {monthText(usual.month)}.
        </p>
      )}
      {advert && (
        <p className="usual">
          <strong>
            {rate(advert.cents, advert.amount)} {each}
          </strong>{' '}
          is the average advertised price {advert.where === 'US' ? 'across the US' : `in ${adPlace(advert.where)}`} for the week to {dayText(advert.until)}: {advert.ads.toLocaleString('en-US')} store ads,{' '}
          {advert.low === advert.high ? 'all at that price' : `from ${rate(advert.low, advert.amount)} to ${rate(advert.high, advert.amount)}`}.
        </p>
      )}

      <div className="actions">
        <a className="button" href={`#add?items=${encodeURIComponent(id)}`}>
          <Glyph name="tag" /> Add a price
        </a>
        {line ? (
          <Stepper value={Math.round(line.need / step)} name={info.name} text={`${sizeText(line.need, info.dim)} in cart`} onChange={(n) => setNeed(id, n * step)} />
        ) : (
          <button type="button" className="button button--quiet" onClick={() => setNeed(id, step)}>
            <Glyph name="cart" /> Put in cart
          </button>
        )}
      </div>

      {rest.length > 0 && (
        <section>
          <h2>Not counted</h2>
          <p className="hint">Prices over three months old, or not confirmed yet.</p>
          <ul className="tags">
            {rest.map((o) => (
              <ShelfTag key={o.store} offer={o} info={info} store={area.store(o.store)} now={area.now} best={false} onRemove={mineAt(o.price)} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );

  function mineAt(p: { from: string; store: string; item: string; amount: number; upc?: string }) {
    if (p.from !== 'me') return undefined;
    const own = s.mine.find((m) => m.store === p.store && m.item === p.item && m.amount === p.amount && m.upc === p.upc);
    return own && (() => forget(own));
  }
}
