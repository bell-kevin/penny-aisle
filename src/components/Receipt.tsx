import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { canShare } from '../engine/post.ts';
import { ageText, dayOf, isCurrent } from '../engine/prices.ts';
import { asPrinted, longForm, nameKey, tidyName } from '../engine/receipt-names.ts';
import { chainOf, guessStore } from '../engine/receipt-store.ts';
import { money, packText, readSize } from '../engine/units.ts';
import type { Area, Store } from '../lib/area.ts';
import { sizesFor } from '../lib/choices.ts';
import { findGoods, findStaples, readPrice } from '../lib/find.ts';
import { linesOf, ownItem } from '../lib/meaning.ts';
import type { Line } from '../lib/meaning.ts';
import { backToList, goOn, readPictures, stopReading, stripOf, useReading } from '../lib/receipt.ts';
import { change, id as newId, useSaved } from '../lib/saved.ts';
import type { Meaning, MyPrice, OwnItem } from '../lib/saved.ts';
import { keep, shareWaiting } from '../lib/share.ts';
import { MEGABYTES } from '../reader/index.ts';
import { Food, Glyph, Sheet, storeLine } from './bits.tsx';
import { StoreSheet } from './StoreSheet.tsx';

function PictureButton({ camera, more, className, children }: { camera?: boolean; more?: boolean; className: string; children: ReactNode }) {
  return (
    <label className={className}>
      <input
        type="file"
        accept="image/*"
        multiple={!camera}
        {...(camera ? { capture: 'environment' as const } : {})}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void readPictures(files, more);
        }}
      />
      {children}
    </label>
  );
}

/** The way in: one big button for the camera, one for a picture that was taken before. */
export function ReceiptButtons() {
  return (
    <section className="snap">
      <PictureButton camera className="button snap__main">
        <Glyph name="camera" />
        Take a picture of your receipt
      </PictureButton>
      <PictureButton className="link">Or choose one you took before</PictureButton>
    </section>
  );
}

/** What the person changed on a row. */
interface Edit {
  item?: string;
  amount?: number | null;
  cents?: number;
  out?: boolean;
  /** The price was compared with the picture. */
  checked?: boolean;
}

export function ReceiptCheck({ area, fallback, toast }: { area: Area; fallback: Store | undefined; toast: (t: string) => void }) {
  const r = useReading();
  const s = useSaved();
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [turn, setTurn] = useState(r.turn);
  const [storeId, setStore] = useState('');
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  if (turn !== r.turn) {
    setTurn(r.turn);
    setEdits({});
    setStore('');
    setDate('');
  }
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [r.phase]);

  const receipt = r.receipt;
  const guess = useMemo(() => (receipt ? guessStore(receipt.top, area.known()) : { store: null, sure: false }), [receipt, area]);
  const store = area.store(storeId) ?? guess.store ?? fallback;
  const sureOfStore = !!storeId || guess.sure;
  const chain = store ? chainOf(store.name) : '';
  const lines = useMemo(() => (receipt ? linesOf(receipt.items, chain, s.names, area.normal, area.goods) : []), [receipt, chain, s.names, area]);

  if (r.phase !== 'check' || !receipt) return <Waiting />;

  const day = date ? dayOf(date) : (receipt.day ?? area.now);
  const rows = lines.map((l) => {
    const e = edits[l.key] ?? {};
    const item = e.item ?? l.item;
    return { ...l, item, amount: e.amount !== undefined ? e.amount : e.item !== undefined && e.item !== l.item ? null : l.amount, out: e.out ?? l.out, cents: e.cents ?? l.bought.cents, checked: e.checked ?? e.cents !== undefined };
  });
  type Row = (typeof rows)[number];
  const edit = (key: string, e: Edit) => setEdits((all) => ({ ...all, [key]: { ...all[key], ...e } }));
  const unclear = (x: Row) => !x.bought.clear && !x.checked;

  const on = rows.filter((x) => !x.out);
  const everyday = on.filter((x) => x.item && !x.item.startsWith('own:'));
  const asking = [...everyday.filter((x) => x.amount === null || unclear(x)), ...on.filter((x) => !everyday.includes(x) && unclear(x))];
  const ready = everyday.filter((x) => !asking.includes(x));
  const private_ = on.filter((x) => !everyday.includes(x) && !asking.includes(x));
  const out = rows.filter((x) => x.out);
  const saving = [...ready, ...private_];
  const sharing = store && !store.id.startsWith('my:') && isCurrent({ day } as MyPrice, area.now) ? ready.length : 0;
  const compare = !receipt.addsUp;

  async function save(share: boolean) {
    if (!store || !saving.length || busy) return;
    setBusy(true);
    const mine: Record<string, OwnItem> = {};
    const names: Record<string, Meaning> = {};
    const prices = new Map<string, MyPrice>();
    for (const x of rows) {
      const name = nameKey(chain, x.bought.code, x.bought.name);
      if (x.out) {
        if (edits[x.key]?.out) names[name] = ['', 0];
        continue;
      }
      if (!saving.includes(x)) continue;
      let item = x.item;
      let amount = x.amount ?? 1;
      if (!item) {
        item = ownItem({ ...s.items, ...mine }, x.bought.name) ?? `own:${newId()}`;
        amount = x.bought.weighed ? 16 : 1;
        mine[item] ??= s.items[item] ?? { name: tidyName(x.bought.name), dim: x.bought.weighed ? 'wt' : 'ct', amount };
      } else names[name] = [item, x.bought.weighed ? 0 : amount];
      const p: MyPrice = { store: store.id, item, cents: x.cents, amount, day, from: 'me' };
      if (!item.startsWith('own:')) p.label = tidyName(x.bought.name);
      if (x.bought.was && x.cents === x.bought.cents) {
        p.deal = 'sale';
        p.was = x.bought.was;
      }
      if (share && sharing && canShare(p)) p.waiting = true;
      // Two kinds of pasta at one store: the cheaper one is the price of pasta there.
      const key = `${item}|${amount}`;
      const had = prices.get(key);
      if (!had || had.cents > p.cents) prices.set(key, p);
    }
    change((x) => ({ items: { ...x.items, ...mine }, names: { ...x.names, ...names } }));
    const list = [...prices.values()];
    keep(list);
    stopReading();
    const n = list.length === 1 ? '1 price' : `${list.length} prices`;
    const waiting = list.filter((p) => p.waiting).length;
    toast(waiting ? `Saved ${n}. Sharing ${waiting} now.` : `Saved ${n} on this phone`);
    if (!waiting) return;
    const { sent, left } = await shareWaiting(area.store);
    toast(left ? `Saved here. ${left === 1 ? "One price isn't" : `${left} prices aren't`} shared yet; that is tried again next time.` : `Saved ${n} and shared ${sent}`);
  }

  const shown = rows.find((x) => x.key === open);
  const iso = new Date(day * 86400000).toISOString().slice(0, 10);
  return (
    <main className="add scan">
      <h1>
        Your receipt
        <small>
          {receipt.addsUp
            ? `The prices add up to its subtotal, ${money(receipt.subtotal!)}, so they were read right.`
            : receipt.subtotal !== null
              ? `The prices don't quite add up to its subtotal, ${money(receipt.subtotal)}, so compare them with the picture.`
              : "Its total isn't in the picture, so compare the prices with it."}
        </small>
      </h1>

      <button type="button" className={`storepick${sureOfStore ? '' : ' storepick--ask'}`} onClick={() => setPicking(true)}>
        <Glyph name="pin" />
        <span>
          <strong>{store?.name ?? 'Which store?'}</strong>
          <small>{sureOfStore ? storeLine(store) : store ? `Is it this one? ${storeLine(store)}` : 'Pick it from the list'}</small>
        </span>
        <span className="link">Change</span>
      </button>
      <label className="when">
        <span>{receipt.day === null && !date ? 'No date in the picture. Bought' : 'Bought'}</span>
        <input type="date" value={iso} max={new Date(area.now * 86400000).toISOString().slice(0, 10)} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span>{ageText(day, area.now)}</span>
      </label>

      {asking.length > 0 && (
        <section>
          <h2>{asking.length === 1 ? 'One question' : `${asking.length} quick questions`}</h2>
          <ul className="drafts">
            {asking.map((x) => (
              <Ask key={x.key} row={x} area={area} store={store?.name ?? ''} unclear={unclear(x)} onEdit={(e) => edit(x.key, e)} onOther={() => setOpen(x.key)} />
            ))}
          </ul>
        </section>
      )}

      {ready.length > 0 && (
        <section>
          <h2>
            {asking.length ? 'Ready' : 'All set'}: {ready.length === 1 ? '1 everyday item' : `${ready.length} everyday items`}
          </h2>
          <ul className="got">
            {ready.map((x) => (
              <Got key={x.key} row={x} area={area} strip={compare} onOpen={() => setOpen(x.key)} />
            ))}
          </ul>
        </section>
      )}

      {private_.length > 0 && (
        <details className="more" open={!ready.length && !asking.length}>
          <summary>
            {private_.length === 1 ? '1 more, just for you' : `${private_.length} more, just for you`}
            <small>Kept on your phone under the names on the receipt, never shared. Tap one that is an everyday item.</small>
          </summary>
          <ul className="got">
            {private_.map((x) => (
              <Got key={x.key} row={x} area={area} strip={compare} onOpen={() => setOpen(x.key)} />
            ))}
          </ul>
        </details>
      )}
      {out.length > 0 && (
        <details className="more">
          <summary>{out.length} left out</summary>
          <ul className="got">
            {out.map((x) => (
              <li key={x.key}>
                <button type="button" onClick={() => edit(x.key, { out: false })}>
                  <span className="got__what">{tidyName(x.bought.name)}</span>
                  <span className="link">Put back</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="actions">
        <PictureButton camera more className="button button--quiet">
          <Glyph name="camera" />
          Add the next part
        </PictureButton>
        <button type="button" className="button button--quiet" onClick={stopReading}>
          Throw away
        </button>
      </div>

      {asking.length > 0 && <p className="hint">{asking.length === 1 ? 'The open question is' : `The ${asking.length} open questions are`} left out if you save now.</p>}
      {sharing > 0 && <p className="hint">Sharing sends the store, the item, its price and the day to public servers. Never the picture, your name or anything else on the receipt.</p>}
      {saving.length > 0 && (
        <div className="savebar">
          {sharing > 0 && (
            <button type="button" className="button" disabled={busy || !store} onClick={() => save(true)}>
              Save and share {sharing}
            </button>
          )}
          <button type="button" className={sharing ? 'button button--quiet' : 'button'} disabled={busy || !store} onClick={() => save(false)}>
            {sharing ? 'Only save here' : `Save ${saving.length}`}
          </button>
        </div>
      )}
      {picking && <StoreSheet area={area} onClose={() => setPicking(false)} onPick={setStore} />}
      {shown && <Change key={shown.key} row={shown} area={area} store={store?.name ?? ''} onEdit={(e) => edit(shown.key, e)} onClose={() => setOpen('')} />}
    </main>
  );
}

type Shown = Line & { cents: number };

/** What a price is for, when the row of the receipt shows another number: three cans at 1.25 are 3.75. */
const each = (b: Shown['bought']) => (b.weighed ? 'per lb' : b.count > 1 ? 'each' : '');

function Strip({ row }: { row: Shown }) {
  const src = stripOf(row.bought.row);
  return src ? <img className="strip" src={src} alt={`On the receipt: ${row.bought.name}, ${money(row.bought.paid)}`} /> : null;
}

function Got({ row: x, area, strip, onOpen }: { row: Shown; area: Area; strip: boolean; onOpen: () => void }) {
  const info = x.item ? area.item(x.item) : null;
  return (
    <li>
      {strip && <Strip row={x} />}
      <button type="button" onClick={onOpen}>
        <Food icon={info?.icon ?? 'label'} />
        <span className="got__what">
          <strong>{info?.name ?? tidyName(x.bought.name)}</strong>
          {info && <small>{asPrinted(x.bought.name)}</small>}
        </span>
        <span className="got__price">
          <b>{money(x.cents)}</b>
          <small>
            {info && x.amount && !x.bought.weighed ? packText(x.amount, info.dim) : each(x.bought)}
            {x.bought.was ? ', on sale' : ''}
          </small>
        </span>
      </button>
    </li>
  );
}

function PriceBox({ cents, name, onChange }: { cents: number; name: string; onChange: (cents: number) => void }) {
  const [text, setText] = useState((cents / 100).toFixed(2));
  return (
    <label className="pricebox">
      <span aria-hidden="true">$</span>
      <span className="quiet-text">Price of {name}</span>
      <input
        inputMode="decimal"
        size={5}
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.,]/g, '');
          setText(t);
          const c = readPrice(t);
          if (c) onChange(c);
        }}
      />
    </label>
  );
}

function Sizes({ row: x, area, store, onEdit }: { row: Shown; area: Area; store: string; onEdit: (e: Edit) => void }) {
  const info = area.item(x.item);
  const [other, setOther] = useState<string | null>(null);
  const normal = area.normal(x.item, true);
  const sizes = useMemo(() => sizesFor(info, x.cents, normal, store), [info, x.cents, normal, store]);
  const all = x.amount && !sizes.includes(x.amount) ? [...sizes, x.amount] : sizes;
  return (
    <>
      <div className="chips chips--small" role="group" aria-label={`Size of ${info.name}`}>
        {all.map((a) => (
          <button key={a} type="button" aria-pressed={a === x.amount && other === null} onClick={() => (setOther(null), onEdit({ amount: a }))}>
            {packText(a, info.dim)}
          </button>
        ))}
        <button type="button" aria-pressed={other !== null} onClick={() => setOther('')}>
          Other size
        </button>
      </div>
      {other !== null && (
        <form
          className="place__zip"
          onSubmit={(e) => {
            e.preventDefault();
            const size = readSize(other) ?? (Number(other) > 0 ? { amount: Number(other), dim: info.dim } : null);
            if (size) onEdit({ amount: size.amount });
          }}
        >
          <label className="field field--small">
            <span className="quiet-text">Size</span>
            <input value={other} autoFocus placeholder={info.dim === 'ct' ? '18 ct' : info.dim === 'vol' ? '52 fl oz' : '3 lb'} onChange={(e) => setOther(e.target.value)} />
          </label>
          <button className="button">OK</button>
        </form>
      )}
    </>
  );
}

/** One row that needs a word from the person: how big it is, or whether the price was read right. */
function Ask({ row: x, area, store, unclear, onEdit, onOther }: { row: Shown; area: Area; store: string; unclear: boolean; onEdit: (e: Edit) => void; onOther: () => void }) {
  const info = x.item ? area.item(x.item) : null;
  const name = info?.name ?? tidyName(x.bought.name);
  const size = !!info && x.amount === null;
  return (
    <li className="draft">
      <Strip row={x} />
      <div className="draft__top">
        <Food icon={info?.icon ?? 'label'} />
        <strong>{size ? `${name}: how big?` : `${name}: is the price right?`}</strong>
        {unclear ? <PriceBox cents={x.cents} name={name} onChange={(cents) => onEdit({ cents, checked: false })} /> : <b className="draft__price">{money(x.cents)} {each(x.bought)}</b>}
      </div>
      {size && <Sizes row={x} area={area} store={store} onEdit={onEdit} />}
      <div className="draft__foot">
        {unclear && (
          <button type="button" className="button button--quiet button--small" onClick={() => onEdit({ checked: true })}>
            <Glyph name="check" />
            {money(x.cents)} is right
          </button>
        )}
        {info && (
          <button type="button" className="link" onClick={onOther}>
            It's something else
          </button>
        )}
        <button type="button" className="link" onClick={() => onEdit({ out: true })}>
          Leave out
        </button>
      </div>
    </li>
  );
}

/** Everything about one row: what it is, its size and its price. */
function Change({ row: x, area, store, onEdit, onClose }: { row: Shown; area: Area; store: string; onEdit: (e: Edit) => void; onClose: () => void }) {
  const s = useSaved();
  const [query, setQuery] = useState('');
  const info = x.item ? area.item(x.item) : null;
  const q = query.trim();
  const hits = useMemo(() => {
    if (q) return [...findStaples(q), ...findGoods(q, new Map(), s.items, new Set(), 4)].slice(0, 8);
    // Nothing typed yet: what the printed words could mean.
    const words = longForm(x.bought.name).split(' ').filter((w) => w.length > 2);
    return [...new Set(words.flatMap((w) => findStaples(w).slice(0, 3)))].filter((id) => id !== x.item).slice(0, 5);
  }, [q, s.items, x.bought.name, x.item]);
  return (
    <Sheet title={tidyName(x.bought.name)} onClose={onClose}>
      <Strip row={x} />
      <div className="draft__top">
        <Food icon={info?.icon ?? 'label'} />
        <strong>{info?.name ?? 'Only for you, under this name'}</strong>
        <PriceBox cents={x.cents} name={info?.name ?? x.bought.name} onChange={(cents) => onEdit({ cents })} />
        {each(x.bought)}
      </div>
      {info && !x.bought.weighed && !x.item.startsWith('own:') && <Sizes row={x} area={area} store={store} onEdit={onEdit} />}
      <label className="field">
        <Glyph name="search" />
        <span className="quiet-text">What is it?</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="It's something else" autoComplete="off" />
      </label>
      <ul className="hits">
        {hits.map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => {
                onEdit({ item: id, amount: x.bought.weighed && area.item(id).dim === 'wt' ? 16 : id.startsWith('own:') ? area.item(id).sizes[0] : null });
                setQuery('');
              }}
            >
              <Food icon={area.item(id).icon} />
              <span>{area.item(id).name}</span>
            </button>
          </li>
        ))}
        {info && (
          <li>
            <button type="button" onClick={() => (onEdit({ item: '', amount: null }), setQuery(''))}>
              <Food icon="label" />
              <span>Keep it as "{tidyName(x.bought.name)}", only for me</span>
            </button>
          </li>
        )}
        <li>
          <button type="button" onClick={() => (onEdit({ out: true }), onClose())}>
            <Glyph name="trash" />
            <span>Leave it out</span>
          </button>
        </li>
      </ul>
      <button type="button" className="button wide" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

/** Before there is a list: asking, loading, reading, or what went wrong. */
function Waiting() {
  const r = useReading();
  const busy = r.phase === 'loading' || r.phase === 'reading';
  const back = () => (r.receipt?.items.length ? backToList() : stopReading());
  return (
    <main className="add">
      <section className="hello reading" aria-live="polite">
        {r.phase === 'ask' && (
          <>
            <h1>Your phone does the reading</h1>
            <p>The picture never leaves it. The first time, it gets what it needs to read: {MEGABYTES} MB, once. After that it works without a signal.</p>
            <button type="button" className="button" onClick={() => void goOn()}>
              Get it and read my receipt
            </button>
          </>
        )}
        {busy && (
          <>
            <h1>{r.phase === 'loading' ? 'Getting ready' : 'Reading your receipt'}</h1>
            <progress max={1} value={r.done} aria-label="How far it is" />
            <p>{r.phase === 'loading' ? (r.done > 0 && r.done < 0.99 ? `${Math.round(r.done * MEGABYTES)} of ${MEGABYTES} MB, only this once` : 'One moment') : 'A long one takes up to a minute. Keep this page open.'}</p>
          </>
        )}
        {r.phase === 'nothing' && (
          <>
            <h1>No prices found in that picture</h1>
            <p>Lay the receipt flat in good light and fill the picture with it. Take a long one in two or three parts.</p>
            <PictureButton camera className="button">
              <Glyph name="camera" />
              Take another picture
            </PictureButton>
            <PictureButton className="link">Or choose one you took before</PictureButton>
          </>
        )}
        {r.phase === 'failed' && (
          <>
            <h1>{r.problem === 'picture' ? "That file didn't open as a picture" : "The reading didn't work just now"}</h1>
            <p>{r.problem === 'picture' ? 'Take a new one, or choose a JPEG or PNG.' : 'The first time needs a connection. If you have one, close a few other tabs and try again.'}</p>
            {r.problem === 'reader' ? (
              <button type="button" className="button" onClick={() => void goOn()}>
                Try again
              </button>
            ) : (
              <PictureButton className="button">Choose another</PictureButton>
            )}
          </>
        )}
        <button type="button" className="link" onClick={back}>
          {busy ? 'Stop' : 'Not now'}
        </button>
      </section>
    </main>
  );
}
