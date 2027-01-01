import { useMemo, useState } from 'react';
import { compareItem } from '../engine/cart.ts';
import { GROUPS, POPULAR, STAPLES } from '../engine/catalog.ts';
import { ageText } from '../engine/prices.ts';
import { packText } from '../engine/units.ts';
import type { Area } from '../lib/area.ts';
import { findGoods, findStaples } from '../lib/find.ts';
import { activeCart, setNeed, useSaved } from '../lib/saved.ts';
import { Food, Glyph, Money, far, perText } from './bits.tsx';
import { PlaceForm } from './PlaceForm.tsx';
import { Scanner } from './Scanner.tsx';

const FIRST = 14;

export function Home({ area }: { area: Area }) {
  const s = useSaved();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [more, setMore] = useState(false);
  const [scanning, setScanning] = useState(false);
  const cart = activeCart(s);

  const priced = useMemo(() => new Set(area.prices.flatMap((p) => (p.upc ? [p.upc] : []))), [area.prices]);
  const typed = query.trim();
  const ids = useMemo(() => {
    if (typed) return [...findStaples(typed), ...findGoods(typed, area.goods, s.items, priced)];
    if (group) return STAPLES.filter((x) => x.group === group).map((x) => x.id);
    // What this household has prices for comes first, then the usual order.
    const mine = new Set(s.mine.map((p) => p.item));
    return [...POPULAR].sort((a, b) => Number(mine.has(b)) - Number(mine.has(a)));
  }, [typed, group, area.goods, s.items, s.mine, priced]);
  const shown = typed || group || more ? ids : ids.slice(0, FIRST);

  return (
    <main>
      {!s.place && (
        <section className="hello">
          <h1>
            Which store is <mark>cheapest</mark>?
          </h1>
          <p>See it for one item, or for your whole cart. No sign-in, no ads.</p>
          <PlaceForm />
        </section>
      )}
      {s.place && <h1 className="quiet-text">Prices near you</h1>}
      <div className="searchbar">
        <label className="field">
          <Glyph name="search" />
          <span className="quiet-text">Find an item</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Milk, eggs, coffee" autoComplete="off" enterKeyHint="search" />
        </label>
        <button type="button" className="round" onClick={() => setScanning(true)} aria-label="Scan a barcode">
          <Glyph name="scan" />
        </button>
      </div>
      {!typed && (
        <nav className="chips" aria-label="Kinds of food">
          {['', ...GROUPS].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g || 'Everything'}
            </button>
          ))}
        </nav>
      )}
      {area.state === 'offline' && (
        <p className="notice">
          The store list didn't load. <button type="button" className="link" onClick={area.reload}>Try again</button>
        </p>
      )}
      <ul className="rows">
        {shown.map((id) => (
          <Row key={id} id={id} area={area} inCart={cart.lines.some((l) => l.item === id)} />
        ))}
      </ul>
      {!typed && !group && !more && (
        <button type="button" className="button button--quiet wide" onClick={() => setMore(true)}>
          Show all {ids.length} items
        </button>
      )}
      {typed && !ids.length && (
        <div className="empty">
          <p>Nothing matches "{typed}" yet.</p>
          <a className="button" href={`#add?q=${encodeURIComponent(typed)}`}>
            Add it with a price
          </a>
        </div>
      )}
      {scanning && <Scanner onClose={() => setScanning(false)} onCode={(upc) => (location.hash = `item/upc:${upc}`)} />}
    </main>
  );
}

function Row({ id, area, inCart }: { id: string; area: Area; inCart: boolean }) {
  const info = area.item(id);
  const best = compareItem(id, info.sizes[0], area.prices, area.now, area.normal).find((o) => !o.off);
  const usual = best ? null : area.average(id);
  // Where there is no monthly average, this week's store ads give an idea.
  const advert = best || usual ? null : area.advert(id);
  const guide = usual ?? advert;
  const guideText = guide && perText({ store: '', item: id, cents: guide.cents, amount: guide.amount, day: 0, from: 'open' }, info);
  const store = best && area.store(best.store);
  return (
    <li className="row">
      <a href={`#item/${encodeURIComponent(id)}`}>
        <Food icon={info.icon} />
        <span className="row__main">
        <span className="row__name">
          <strong>{info.name}</strong>
          {best && (
            <span>
              {store?.name}
              {store && far(store) ? `, ${far(store)}` : ''}
            </span>
          )}
          {best && <small>{ageText(best.price.day, area.now)}</small>}
          {!best && <span>{guide ? `${usual ? 'Usual price' : 'In store ads'}${guide.where === 'US' ? '' : `, ${guide.where}`}` : 'No price yet'}</span>}
        </span>
        {best && (
          <span className={`row__price${best.current ? '' : ' row__price--old'}`}>
            <Money cents={best.price.cents} />
            <small>{info.loose && best.price.amount === 16 ? 'per lb' : packText(best.price.amount, info.dim)}</small>
          </span>
        )}
        {guideText && (
          <span className="row__usual">
            {guideText.rate}
            <small>{guideText.unit}</small>
          </span>
        )}
        </span>
      </a>
      <button type="button" className={`round${inCart ? ' round--on' : ''}`} aria-pressed={inCart} aria-label={inCart ? `${info.name} is in your cart. Take it out` : `Put ${info.name} in your cart`} onClick={() => setNeed(id, inCart ? 0 : info.sizes[0])}>
        <Glyph name={inCart ? 'check' : 'plus'} />
      </button>
    </li>
  );
}
