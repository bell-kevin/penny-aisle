import { useMemo, useState } from 'react';
import { isFor } from '../engine/cart.ts';
import { canShare } from '../engine/post.ts';
import { isCurrent } from '../engine/prices.ts';
import { streetWords } from '../engine/street.ts';
import { PER, money, readSize, sizeText, unitMoney } from '../engine/units.ts';
import type { Dim } from '../engine/units.ts';
import type { Area, ItemInfo, Store } from '../lib/area.ts';
import { lookUp } from '../lib/barcode.ts';
import { findGoods, findStaples, readPrice, splitPrice } from '../lib/find.ts';
import { activeCart, change, id as newId, useSaved } from '../lib/saved.ts';
import type { MyPrice } from '../lib/saved.ts';
import { keep, shareWaiting } from '../lib/share.ts';
import { Food, Glyph, Sheet, storeLine } from './bits.tsx';
import { PlaceForm } from './PlaceForm.tsx';
import { Scanner } from './Scanner.tsx';

interface Draft {
  item: string;
  amount: number;
  price: string;
  sale: boolean;
}

/** Loose food is priced by the pound, so that comes first when typing what a shelf says. */
const sizesOf = (info: ItemInfo) => (info.loose ? [16, ...info.sizes.filter((a) => a !== 16)] : info.sizes);

/** Nearest first, except that dollar stores count as three miles farther: most people buy their groceries elsewhere. */
const likely = (stores: Store[]) => {
  const rank = (x: Store) => (x.far ?? -1) + (/^(dollar |family dollar)/i.test(x.name) ? 3 : 0);
  return [...stores].sort((a, b) => rank(a) - rank(b));
};

/** One screen for one price or a whole receipt: pick the store once, then type prices down the list. */
export function AddPage({ area, params, toast }: { area: Area; params: URLSearchParams; toast: (t: string) => void }) {
  const s = useSaved();
  const [storeId, setStore] = useState(() => params.get('store') ?? '');
  const store = area.store(storeId || s.lastStore) ?? likely(area.stores)[0];
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const ids = params.get('items')?.split(',').filter(Boolean) ?? [];
    return ids.map((item) => ({ item, amount: sizesOf(area.item(item))[0], price: '', sale: false }));
  });

  // Coming from the cart, everything in it that this store has no current price for is ready to fill in.
  const fromCart = params.get('cart') === '1';
  const [touched, setTouched] = useState<Record<string, Draft>>({});
  const cartDrafts = useMemo(() => {
    if (!fromCart || !store) return [];
    return activeCart(s).lines
      .filter((l) => !drafts.some((d) => d.item === l.item) && !area.prices.some((p) => p.store === store.id && isFor(p, l.item) && isCurrent(p, area.now)))
      .map((l) => touched[l.item] ?? { item: l.item, amount: sizesOf(area.item(l.item))[0], price: '', sale: false });
  }, [fromCart, store, s, drafts, area, touched]);

  const rows = [...drafts, ...cartDrafts];
  const edit = (d: Draft) => (drafts.some((x) => x.item === d.item) ? setDrafts((all) => all.map((x) => (x.item === d.item ? d : x))) : setTouched((t) => ({ ...t, [d.item]: d })));

  function add(item: string, cents: number | null = null, amount?: number) {
    setDrafts((all) => [{ item, amount: amount ?? sizesOf(area.item(item))[0], price: cents ? (cents / 100).toFixed(2) : (touched[item]?.price ?? ''), sale: false }, ...all.filter((d) => d.item !== item)]);
    setQuery('');
  }

  async function scanned(upc: string) {
    const id = `upc:${upc}`;
    if (area.goods.has(upc) || s.items[id]) return add(id);
    toast('Looking up that barcode');
    const item = await lookUp(upc);
    if (item) change((x) => ({ items: { ...x.items, [id]: item } }));
    else toast("Nobody has named that barcode yet. You can still save its price.");
    add(id, null, item?.amount ?? 1);
  }

  const typed = splitPrice(query);
  const priced = useMemo(() => new Set(area.goods.keys()), [area.goods]);
  const hits = typed.text ? [...findStaples(typed.text), ...findGoods(typed.text, area.goods, s.items, priced, 8)].slice(0, 7) : [];

  function addOwn() {
    const size = readSize(typed.text);
    const key = `own:${newId()}`;
    const item = { name: typed.text.slice(0, 60), dim: (size?.dim ?? 'ct') as Dim, amount: size?.amount ?? 1 };
    change((x) => ({ items: { ...x.items, [key]: item } }));
    add(key, typed.cents, item.amount);
  }

  const ready = rows.filter((d) => readPrice(d.price));

  async function save(share: boolean) {
    if (!store || !ready.length || busy) return;
    setBusy(true);
    const prices: MyPrice[] = ready.map((d) => {
      const known = s.items[d.item];
      const good = area.goods.get(d.item.replace(/^upc:/, ''));
      const exact = d.item.startsWith('upc:');
      const of = exact ? (known?.item ?? good?.[2]) : '';
      const p: MyPrice = { store: store.id, item: of || d.item, cents: readPrice(d.price)!, amount: d.amount, day: area.now, from: 'me' };
      if (exact) {
        p.upc = d.item.slice(4);
        p.label = area.item(d.item).name;
      }
      if (d.sale) p.deal = 'sale';
      if (share && canShare(p)) p.waiting = true;
      return p;
    });
    keep(prices);
    setDrafts([]);
    setTouched({});
    setBusy(false);
    const n = prices.length === 1 ? '1 price' : `${prices.length} prices`;
    if (!prices.some((p) => p.waiting)) {
      toast(`Saved ${n} on this phone`);
      return;
    }
    toast(`Saved ${n}. Sharing now.`);
    const { sent, left } = await shareWaiting(area.store);
    toast(left ? `Saved here. ${left === 1 ? "One price isn't" : `${left} prices aren't`} shared yet; that is tried again next time.` : `Saved and shared ${sent === 1 ? '1 price' : `${sent} prices`}`);
  }

  if (!store && area.state === 'loading')
    return (
      <main>
        <p className="hint">Finding the stores near you...</p>
      </main>
    );
  if (!store)
    return (
      <main>
        <section className="hello">
          <h1>Where are you shopping?</h1>
          <p>Then pick your store from a list.</p>
          <PlaceForm />
          <button type="button" className="link" onClick={() => setPicking(true)}>
            Or type the store's name
          </button>
        </section>
        {picking && <StoreSheet area={area} onClose={() => setPicking(false)} onPick={setStore} />}
      </main>
    );

  const sharable = !store.id.startsWith('my:') && ready.some((d) => !d.item.startsWith('own:'));
  return (
    <main className="add">
      <h1 className="quiet-text">Add prices</h1>
      <button type="button" className="storepick" onClick={() => setPicking(true)}>
        <Glyph name="pin" />
        <span>
          <strong>{store.name}</strong>
          <small>{storeLine(store)}</small>
        </span>
        <span className="link">Change</span>
      </button>

      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (hits.length) add(hits[0], typed.cents);
          else if (typed.text) addOwn();
        }}
      >
        <label className="field">
          <Glyph name="search" />
          <span className="quiet-text">Item, and its price if you like</span>
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Eggs 2.97" autoComplete="off" enterKeyHint="done" />
        </label>
        <button type="button" className="round" onClick={() => setScanning(true)} aria-label="Scan a barcode">
          <Glyph name="scan" />
        </button>
      </form>
      {typed.text && (
        <ul className="hits">
          {hits.map((x) => (
            <li key={x}>
              <button type="button" onClick={() => add(x, typed.cents)}>
                <Food icon={area.item(x).icon} />
                <span>{area.item(x).name}</span>
                {typed.cents && <b>{money(typed.cents)}</b>}
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={addOwn}>
              <Food icon="label" />
              <span>Something else: {typed.text}</span>
            </button>
          </li>
        </ul>
      )}

      {rows.length > 0 ? (
        <ul className="drafts">
          {rows.map((d, i) => (
            <DraftRow key={d.item} draft={d} area={area} focus={i === 0 && drafts.length > 0 && !d.price} onChange={edit} onRemove={drafts.includes(d) ? () => setDrafts((all) => all.filter((x) => x !== d)) : undefined} />
          ))}
        </ul>
      ) : (
        !typed.text && <p className="hint">Type an item and its price together, like on a receipt: "milk 3.49". Or scan the barcode.</p>
      )}

      {ready.length > 0 && (
        <div className="savebar">
          {sharable && (
            <button type="button" className="button" disabled={busy} onClick={() => save(true)}>
              Save and share{ready.length > 1 ? ` ${ready.length}` : ''}
            </button>
          )}
          <button type="button" className={sharable ? 'button button--quiet' : 'button'} disabled={busy} onClick={() => save(false)}>
            {sharable ? 'Only save here' : `Save ${ready.length === 1 ? 'price' : `${ready.length} prices`}`}
          </button>
          {sharable && <p>Sharing sends the store, the item, the price and the day to public servers. No name, no account.</p>}
        </div>
      )}
      {picking && <StoreSheet area={area} onClose={() => setPicking(false)} onPick={setStore} />}
      {scanning && <Scanner onClose={() => setScanning(false)} onCode={(upc) => void scanned(upc)} />}
    </main>
  );
}

function DraftRow({ draft: d, area, focus, onChange, onRemove }: { draft: Draft; area: Area; focus: boolean; onChange: (d: Draft) => void; onRemove?: () => void }) {
  const info = area.item(d.item);
  const [other, setOther] = useState<string | null>(null);
  const cents = readPrice(d.price);
  const usual = sizesOf(info);
  const sizes = usual.includes(d.amount) ? usual : [...usual, d.amount];
  return (
    <li className="draft">
      <div className="draft__top">
        <Food icon={info.icon} />
        <strong>{info.name}</strong>
        <label className="pricebox">
          <span aria-hidden="true">$</span>
          <span className="quiet-text">Price of {info.name}</span>
          <input inputMode="decimal" size={5} value={d.price} placeholder="0.00" autoFocus={focus} onChange={(e) => onChange({ ...d, price: e.target.value.replace(/[^\d.,]/g, '') })} />
        </label>
      </div>
      <div className="chips chips--small" role="group" aria-label={`Size of ${info.name}`}>
        {sizes.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={a === d.amount && other === null}
            onClick={() => {
              setOther(null);
              onChange({ ...d, amount: a });
            }}
          >
            {info.loose && a === 16 ? 'per lb' : sizeText(a, info.dim)}
          </button>
        ))}
        <button type="button" aria-pressed={other !== null} onClick={() => setOther('')}>
          Other size
        </button>
      </div>
      {other !== null && (
        <label className="field field--small">
          <span className="quiet-text">Size</span>
          <input
            value={other}
            autoFocus
            placeholder={info.dim === 'ct' ? '18 ct' : info.dim === 'vol' ? '52 fl oz' : '14 oz'}
            onChange={(e) => {
              setOther(e.target.value);
              const size = readSize(e.target.value) ?? (Number(e.target.value) > 0 ? { amount: Number(e.target.value), dim: info.dim } : null);
              if (size) onChange({ ...d, amount: size.amount });
            }}
          />
        </label>
      )}
      <div className="draft__foot">
        <label className="tick">
          <input type="checkbox" checked={d.sale} onChange={(e) => onChange({ ...d, sale: e.target.checked })} /> On sale
        </label>
        {onRemove && (
          <button type="button" className="link" onClick={onRemove}>
            Remove
          </button>
        )}
        {cents !== null && <Verdict item={d.item} cents={cents} amount={d.amount} area={area} />}
      </div>
    </li>
  );
}

/** Says at once whether a price is any good, even before any store nearby has one. */
function Verdict({ item, cents, amount, area }: { item: string; cents: number; amount: number; area: Area }) {
  const info = area.item(item);
  const known = area.goods.get(item.replace(/^upc:/, ''))?.[2] || item;
  const usual = area.average(known);
  const others = area.prices.filter((p) => isFor(p, known) && isCurrent(p, area.now)).map((p) => p.cents / p.amount);
  const rate = cents / amount;
  const per = PER[info.per];
  const unit = `${unitMoney(rate * per.amount)} ${info.per === 'each' ? 'each' : `per ${per.label}`}`;
  if (usual) {
    const diff = Math.round((rate / (usual.cents / usual.amount) - 1) * 100);
    if (diff < -85 || diff > 900) return <p className="verdict verdict--odd">{unit}. Is that right?</p>;
    if (Math.abs(diff) <= 3) return <p className="verdict">{unit}, right at the usual price</p>;
    return (
      <p className={`verdict${diff < 0 ? ' verdict--good' : ''}`}>
        {unit}, {Math.abs(diff)}% {diff < 0 ? 'under' : 'over'} the usual price
      </p>
    );
  }
  const best = others.length ? Math.min(...others) : null;
  return (
    <p className={`verdict${best && rate < best ? ' verdict--good' : ''}`}>
      {unit}
      {best ? (rate <= best ? ', the best near you' : `; ${unitMoney(best * per.amount)} is the best near you`) : ''}
    </p>
  );
}

function StoreSheet({ area, onClose, onPick }: { area: Area; onClose: () => void; onPick: (id: string) => void }) {
  const s = useSaved();
  const [query, setQuery] = useState('');
  const used = new Set(s.mine.map((p) => p.store));
  const q = streetWords(query.trim());
  const list = likely(area.stores)
    .filter((x) => !q || streetWords(`${x.name} ${x.street} ${x.city}`).includes(q))
    .sort((a, b) => Number(used.has(b.id)) - Number(used.has(a.id)))
    .slice(0, 30);
  const pick = (x: Store | string) => {
    onPick(typeof x === 'string' ? x : x.id);
    onClose();
  };
  function own() {
    const id = `my:${newId()}`;
    change((x) => ({ stores: [...x.stores, [id, query.trim().slice(0, 40), 0, 0, '', '', '']], lastStore: id }));
    pick(id);
  }
  return (
    <Sheet title="Which store?" onClose={onClose}>
      <label className="field">
        <Glyph name="search" />
        <span className="quiet-text">Find a store</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Store name or street" autoComplete="off" />
      </label>
      <ul className="hits hits--stores">
        {list.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => pick(x)}>
              <span>
                <strong>{x.name}</strong>
                <small>{storeLine(x)}</small>
              </span>
            </button>
          </li>
        ))}
        {q.length > 1 && (
          <li>
            <button type="button" onClick={own}>
              <Glyph name="plus" />
              <span>
                <strong>Add "{query.trim()}"</strong>
                <small>Not on the map, so its prices stay on this phone</small>
              </span>
            </button>
          </li>
        )}
      </ul>
    </Sheet>
  );
}
