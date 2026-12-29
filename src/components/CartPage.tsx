import { useMemo, useState } from 'react';
import { compareCart } from '../engine/cart.ts';
import type { Comparison, Line, StoreCart } from '../engine/cart.ts';
import { STARTER_CARTS } from '../engine/catalog.ts';
import { money, sizeText } from '../engine/units.ts';
import type { Area } from '../lib/area.ts';
import { findGoods, findStaples } from '../lib/find.ts';
import { activeCart, addCart, cartToText, change, setNeed, starterLines, useSaved } from '../lib/saved.ts';
import { Food, Glyph, Money, Sheet, Stepper, far, storeLine } from './bits.tsx';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function CartPage({ area, toast }: { area: Area; toast: (t: string, undo?: () => void) => void }) {
  const s = useSaved();
  const cart = activeCart(s);
  const [sheet, setSheet] = useState<'' | 'new' | 'name'>('');
  const result = useMemo(() => compareCart(cart.lines, area.prices, area.now, area.normal), [cart.lines, area.prices, area.now, area.normal]);

  async function share() {
    const url = `${location.origin}${location.pathname}#c=${cartToText(cart)}`;
    try {
      if (navigator.share) await navigator.share({ title: cart.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast("The link couldn't be copied");
    }
  }

  return (
    <main>
      <nav className="chips chips--carts" aria-label="Your carts">
        {s.carts.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === cart.id} onClick={() => change(() => ({ cart: c.id }))}>
            {c.name}
          </button>
        ))}
        <button type="button" className="chips__new" onClick={() => setSheet('new')}>
          <Glyph name="plus" /> New cart
        </button>
      </nav>

      {!cart.lines.length ? (
        <Starters />
      ) : (
        <>
          <Result result={result} area={area} lines={cart.lines} />
          <section>
            <h2>{count(cart.lines.length, 'item')} in {cart.name}</h2>
            <ul className="rows">
              {cart.lines.map((l) => {
                const info = area.item(l.item);
                const step = info.sizes[0];
                return (
                  <li key={l.item} className="row row--cart">
                    <a href={`#item/${encodeURIComponent(l.item)}`}>
                      <Food icon={info.icon} />
                      <span className="row__name">
                        <strong>{info.name}</strong>
                        {result.stores.length > 0 && result.unknown.includes(l) && <span>No price near you yet</span>}
                      </span>
                    </a>
                    <Stepper value={Math.round(l.need / step)} name={info.name} text={sizeText(l.need, info.dim)} onChange={(n) => setNeed(l.item, n * step)} />
                  </li>
                );
              })}
            </ul>
          </section>
          <QuickAdd area={area} />
          <div className="actions actions--quiet">
            <button type="button" onClick={share}>
              <Glyph name="share" /> Send this cart
            </button>
            <button type="button" onClick={() => setSheet('name')}>
              <Glyph name="edit" /> Rename
            </button>
            <button
              type="button"
              onClick={() => {
                const before = s.carts;
                change((x) => {
                  const left = x.carts.filter((c) => c.id !== cart.id);
                  return left.length ? { carts: left, cart: left[0].id } : { carts: [{ id: 'first', name: 'My cart', lines: [] }], cart: 'first' };
                });
                toast(`Deleted ${cart.name}`, () => change(() => ({ carts: before, cart: cart.id })));
              }}
            >
              <Glyph name="trash" /> Delete
            </button>
          </div>
        </>
      )}
      {sheet && (
        <NameSheet
          title={sheet === 'new' ? 'New cart' : 'Rename cart'}
          start={sheet === 'new' ? '' : cart.name}
          starters={sheet === 'new'}
          onClose={() => setSheet('')}
          onName={(name) => (sheet === 'new' ? addCart(name, []) : change((x) => ({ carts: x.carts.map((c) => (c.id === cart.id ? { ...c, name } : c)) })))}
        />
      )}
    </main>
  );
}

function Starters() {
  return (
    <section className="starters">
      <h1>Compare a whole cart</h1>
      <p>Start with one of these and change it, or go back to Prices and add your own.</p>
      <ul>
        {STARTER_CARTS.map((c, i) => (
          <li key={c.name}>
            <button type="button" onClick={() => addCart(c.name, starterLines(i))}>
              <Food icon={c.icon} />
              <strong>{c.name}</strong>
              <span>{c.items.length} items</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SHOWN = 4;

function Result({ result, area, lines }: { result: Comparison; area: Area; lines: Line[] }) {
  const [all, setAll] = useState(false);
  const { stores, winner, unknown, saves, split } = result;
  const items = lines.length;
  const priced = items - unknown.length;
  if (!stores.length) {
    // Nothing to compare yet, but the official averages still say what a cart like this costs.
    const usual = lines.flatMap((l) => {
      const a = area.average(l.item);
      return a ? [(a.cents / a.amount) * l.need] : [];
    });
    return (
      <section className="empty">
        <p>{area.state === 'none' ? 'Set your location, then add a price or two to compare stores.' : 'No store near you has a price for these yet. Add what you paid last time and the comparing starts.'}</p>
        <a className="button" href="#add?cart=1">
          <Glyph name="tag" /> Add prices
        </a>
        {usual.length > 0 && (
          <p className="usual">
            <strong>About {money(usual.reduce((n, c) => n + c, 0))}</strong> is the usual price {usual.length === items ? (items === 1 ? 'for it' : `for all ${items}`) : `for ${usual.length} of these ${items}`}, going by official averages.
          </p>
        )}
      </section>
    );
  }

  const full = stores.filter((x) => x.full);
  const priciest = area.store(full.at(-1)?.store ?? '')?.name;
  const heading = winner ? (
    <>
      {area.store(winner.store)?.name} is cheapest
      {saves >= 100 && <small>{money(saves)} less than at {priciest === area.store(winner.store)?.name ? `another ${priciest}` : priciest}</small>}
    </>
  ) : full.length === 1 && stores.length === 1 ? (
    <>Only one store has prices so far</>
  ) : full.length === 1 ? (
    <>
      Only {area.store(full[0].store)?.name} has every price
      <small>Fill in another store to see which is cheaper</small>
    </>
  ) : (
    <>
      No winner yet
      <small>No store has a current price for everything</small>
    </>
  );
  const listed = all ? stores : stores.slice(0, SHOWN);
  return (
    <section className="result" aria-live="polite">
      <h1>{heading}</h1>
      {unknown.length > 0 && (
        <p className="notice">
          Totals leave out {count(unknown.length, 'item')} that no store here has a price for, so they cover {priced} of {items}.
        </p>
      )}
      <h2 className="quiet-text">Totals by store</h2>
      <ul className="tags">
        {listed.map((c) => (
          <CartTag key={c.store} cart={c} area={area} best={c === winner} priced={priced} />
        ))}
      </ul>
      {stores.length > SHOWN && !all && (
        <button type="button" className="button button--quiet wide" onClick={() => setAll(true)}>
          Show all {stores.length} stores
        </button>
      )}
      {split && (
        <a className="split" href="#cart/two">
          <span>
            <strong>Two stops: {money(split.total)}</strong>
            <span>
              {area.store(split.stores[0])?.name} and {area.store(split.stores[1])?.name}
              {split.saves !== null && `, ${money(split.saves)} less than one stop`}
            </span>
          </span>
          <Glyph name="go" />
        </a>
      )}
    </section>
  );
}

function CartTag({ cart: c, area, best, priced }: { cart: StoreCart; area: Area; best: boolean; priced: number }) {
  const store = area.store(c.store);
  const parts = [count(c.real, 'real price'), c.guesses && count(c.guesses, 'guess', 'guesses'), c.missing && `${c.missing} missing`].filter(Boolean).join(', ');
  return (
    <li className={`tag tag--cart${best ? ' tag--best' : ''}${c.full ? '' : ' tag--guess'}`}>
      <a className="tag__main" href={`#cart/at/${c.store}`}>
        <div className="tag__what">
          <h3>{store?.name}</h3>
          {storeLine(store) && <p>{storeLine(store)}</p>}
          <p className="tag__from">{c.full ? `A current price for ${priced === 1 ? 'it' : `all ${priced}`}` : parts}</p>
        </div>
        <div className="tag__pay">
          {!c.full && <span>{c.missing ? 'more than' : 'about'}</span>}
          <Money cents={c.total} />
        </div>
      </a>
    </li>
  );
}

function QuickAdd({ area }: { area: Area }) {
  const s = useSaved();
  const [query, setQuery] = useState('');
  const priced = useMemo(() => new Set(area.prices.flatMap((p) => (p.upc ? [p.upc] : []))), [area.prices]);
  const have = activeCart(s).lines.map((l) => l.item);
  const hits = query.trim() ? [...findStaples(query), ...findGoods(query, area.goods, s.items, priced, 8)].filter((x) => !have.includes(x)).slice(0, 6) : [];
  return (
    <div className="quickadd">
      <label className="field">
        <Glyph name="plus" />
        <span className="quiet-text">Add an item to this cart</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Add an item" autoComplete="off" />
      </label>
      {hits.length > 0 && (
        <ul className="hits">
          {hits.map((x) => (
            <li key={x}>
              <button
                type="button"
                onClick={() => {
                  setNeed(x, area.item(x).sizes[0]);
                  setQuery('');
                }}
              >
                <Food icon={area.item(x).icon} />
                {area.item(x).name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NameSheet({ title, start, starters, onClose, onName }: { title: string; start: string; starters: boolean; onClose: () => void; onName: (n: string) => void }) {
  const [name, setName] = useState(start);
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          onName(name.trim() || 'New cart');
          onClose();
        }}
      >
        <label className="field">
          <span className="quiet-text">Name</span>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Weekly shop" autoFocus />
        </label>
        <button className="button">{starters ? 'Start empty' : 'Save'}</button>
      </form>
      {starters && (
        <>
          <h3>Or start from one of these</h3>
          <ul className="hits">
            {STARTER_CARTS.map((c, i) => (
              <li key={c.name}>
                <button
                  type="button"
                  onClick={() => {
                    addCart(name.trim() || c.name, starterLines(i));
                    onClose();
                  }}
                >
                  <Food icon={c.icon} />
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

const WHY = { old: 'over 3 months old', nearby: 'what stores nearby charge', average: 'official average' };

/** The cart as a receipt from one store. */
export function StoreCartPage({ id, area }: { id: string; area: Area }) {
  const cart = activeCart(useSaved());
  const result = compareCart(cart.lines, area.prices, area.now, area.normal);
  const c = result.stores.find((x) => x.store === id);
  const store = area.store(id);
  if (!c) return <main><div className="empty"><p>No prices for this cart here yet.</p><a className="button" href={`#add?store=${id}&cart=1`}>Add prices</a></div></main>;
  const open = c.lines.length - c.real + result.unknown.length;
  return (
    <main>
      <header className="item">
        <div>
          <h1>{store?.name}</h1>
          <p>{[far(store), store?.street, store?.city].filter(Boolean).join(', ')}</p>
          {store?.far != null && (
            <a href={directions(store)} target="_blank" rel="noreferrer">
              Directions
            </a>
          )}
        </div>
      </header>
      <table className="receipt">
        <caption className="quiet-text">{cart.name} at {store?.name}</caption>
        <tbody>
          {c.lines.map((l) => {
            const info = area.item(l.line.item);
            const b = l.buy;
            return (
              <tr key={l.line.item} className={l.state === 'real' ? '' : 'receipt__guess'}>
                <th scope="row">
                  {info.name}
                  <small>
                    {b && l.state === 'real' ? bought(b.packs, b.price.amount, l.line.need, info.dim) : sizeText(l.line.need, info.dim)}
                    {l.why && `, guess: ${WHY[l.why]}`}
                    {b?.price.label && info.staple && l.state === 'real' && <span>{b.price.label}</span>}
                  </small>
                </th>
                <td>{l.state === 'missing' ? 'no price' : money(l.cents)}</td>
              </tr>
            );
          })}
          {result.unknown.map((l) => (
            <tr key={l.item} className="receipt__guess">
              <th scope="row">
                {area.item(l.item).name}
                <small>{sizeText(l.need, area.item(l.item).dim)}</small>
              </th>
              <td>no price</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              {c.full && !result.unknown.length ? 'Total' : c.missing || result.unknown.length ? 'Total so far' : 'About'}
              <small>Before tax and coupons</small>
            </th>
            <td>
              <Money cents={c.total} />
            </td>
          </tr>
        </tfoot>
      </table>
      {open > 0 && (
        <a className="button wide" href={`#add?store=${id}&cart=1`}>
          <Glyph name="tag" /> Fill in {count(open, 'price')}
        </a>
      )}
    </main>
  );
}

function bought(packs: number | null, amount: number, need: number, dim: Parameters<typeof sizeText>[1]): string {
  if (packs === null) return sizeText(need, dim);
  const size = sizeText(amount, dim);
  if (packs === 1) return amount > need * 1.05 ? `${size}, a bigger pack` : size;
  return `${packs} × ${size}`;
}

/** Opens the phone's own maps app where that's possible, and OpenStreetMap elsewhere. */
function directions(s: { lat: number; lon: number; name: string }): string {
  const ua = navigator.userAgent;
  if (/Android/.test(ua)) return `geo:${s.lat},${s.lon}?q=${s.lat},${s.lon}(${encodeURIComponent(s.name)})`;
  if (/iPhone|iPad|Macintosh/.test(ua)) return `https://maps.apple.com/?daddr=${s.lat},${s.lon}`;
  return `https://www.openstreetmap.org/directions?to=${s.lat}%2C${s.lon}`;
}

export function TwoStops({ area }: { area: Area }) {
  const cart = activeCart(useSaved());
  const { split, winner } = compareCart(cart.lines, area.prices, area.now, area.normal);
  if (!split) return <main><div className="empty"><p>One stop is just as good for this cart.</p><a className="button" href="#cart">Back to the cart</a></div></main>;
  return (
    <main>
      <header className="item">
        <div>
          <h1>Two stops, {money(split.total)}</h1>
          {split.saves !== null && winner && <p>{money(split.saves)} less than getting it all at {area.store(winner.store)?.name}.</p>}
        </div>
      </header>
      {split.stores.map((id) => {
        const here = split.lines.filter((l) => l.store === id);
        return (
          <section key={id}>
            <h2>
              {area.store(id)?.name}
              <small>{storeLine(area.store(id))}</small>
            </h2>
            <table className="receipt">
              <tbody>
                {here.map((l) => (
                  <tr key={l.line.item}>
                    <th scope="row">
                      {area.item(l.line.item).name}
                      <small>{bought(l.buy.packs, l.buy.price.amount, l.line.need, area.item(l.line.item).dim)}</small>
                    </th>
                    <td>{money(l.buy.cents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{count(here.length, 'item')}</th>
                  <td>{money(here.reduce((n, l) => n + l.buy.cents, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </section>
        );
      })}
    </main>
  );
}
