import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Offer } from '../engine/cart.ts';
import { ageText } from '../engine/prices.ts';
import type { Price } from '../engine/prices.ts';
import { streetOnly } from '../engine/street.ts';
import { PER, money, packText, unitMoney } from '../engine/units.ts';
import type { ItemInfo, Store } from '../lib/area.ts';

const PATHS = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM20 20l-4.8-4.8',
  pin: 'M12 21s7-6.1 7-11.4A7 7 0 0 0 5 9.6C5 14.9 12 21 12 21ZM12 12.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  back: 'M19 12H5m6-6-6 6 6 6',
  close: 'm6 6 12 12M18 6 6 18',
  cart: 'M3 4h2.2l2.3 10.6h9.9L19.8 7H6M9 19.4h.01M16 19.4h.01',
  tag: 'M4 12.2V5a1 1 0 0 1 1-1h7.2L20 11.8a1.5 1.5 0 0 1 0 2.1L13.9 20a1.5 1.5 0 0 1-2.1 0L4 12.2ZM8.2 8.2h.01',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8.5v7M12 8.5v7M16 8.5v7',
  share: 'M12 15V4m0 0L8 8m4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6',
  trash: 'M5 7h14M10 7V4.8h4V7M7 7l.8 12.2h8.4L17 7',
  edit: 'M5 19h3.4L19 8.4 15.6 5 5 15.6V19Z',
  go: 'm9 6 6 6-6 6',
  camera: 'M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2.2h5.4L16.2 7h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9ZM12 16.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z',
} as const;

export function Glyph({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Food({ icon }: { icon: string }) {
  return (
    <svg className="food" aria-hidden="true">
      <use href={`./food.svg#${icon}`} />
    </svg>
  );
}

/** A price the way a shelf tag prints it: small dollar sign, big dollars, raised cents. */
export function Money({ cents }: { cents: number }) {
  const [dollars, rest] = (Math.round(cents) / 100).toFixed(2).split('.');
  return (
    <span className="money">
      <span className="quiet-text">{money(cents)}</span>
      <span aria-hidden="true">
        <sup>$</sup>
        {dollars}
        <sup>{rest}</sup>
      </span>
    </span>
  );
}

export const far = (s: Store | undefined) => (s?.far == null ? '' : s.far < 0.1 ? 'right here' : `${s.far < 10 ? s.far.toFixed(1) : Math.round(s.far)}\u00a0mi`);

/** Two stores of one chain need telling apart; the street does that. */
export function storeLine(s: Store | undefined): string {
  return [far(s), (s && streetOnly(s.street)) || s?.city].filter(Boolean).join(', ');
}

export function perText(p: Price, info: ItemInfo): { rate: string; unit: string } {
  const per = PER[info.per];
  return { rate: unitMoney((p.cents / p.amount) * per.amount), unit: info.per === 'each' ? 'each' : `per ${per.label}` };
}

const FROM = { me: 'You', shopper: 'A shopper', open: 'Open Prices' };
export function fromText(p: Price, now: number): string {
  const who = p.from === 'shopper' && (p.agree ?? 1) > 1 ? `${p.agree} shoppers` : FROM[p.from];
  return `${who}, ${ageText(p.day, now)}`;
}

export const dealText = (p: Price) => (p.deal === 'sale' ? 'On sale' : p.deal === 'card' ? 'With store card' : '');

/** One store's price, drawn as the tag on the shelf: unit price on the left, what you pay on the right. */
export function ShelfTag({ offer, info, store, now, best, onRemove }: { offer: Offer; info: ItemInfo; store: Store | undefined; now: number; best: boolean; onRemove?: () => void }) {
  const p = offer.price;
  const per = perText(p, info);
  const size = info.loose && p.amount === 16 && !p.upc ? 'per lb' : packText(p.amount, info.dim);
  return (
    <li className={`tag${best ? ' tag--best' : ''}${offer.current ? '' : ' tag--old'}`}>
      <div className="tag__unit">
        <strong>{per.rate}</strong>
        <span>{per.unit}</span>
      </div>
      <div className="tag__main">
      <div className="tag__what">
        <h3>{store?.name ?? 'A store'}</h3>
        {storeLine(store) && <p>{storeLine(store)}</p>}
        {p.label && info.staple && <p className="tag__label">{p.label}</p>}
        <p className="tag__from">{fromText(p, now)}</p>
        {offer.off && <p className="tag__warn">Far below normal. Waiting for a second shopper.</p>}
      </div>
      <div className="tag__pay">
        <Money cents={p.cents} />
        <span>{size}</span>
        {p.deal && <span className="tag__deal">{dealText(p)}</span>}
      </div>
      </div>
      {onRemove && (
        <button type="button" className="tag__remove" onClick={onRemove}>
          Remove my price
        </button>
      )}
    </li>
  );
}

export function Stepper({ value, onChange, text, name }: { value: number; onChange: (n: number) => void; text: string; name: string }) {
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(value - 1)} aria-label={value > 1 ? `Less ${name}` : `Take ${name} out`}>
        <Glyph name={value > 1 ? 'minus' : 'trash'} />
      </button>
      <output>{text}</output>
      <button type="button" onClick={() => onChange(value + 1)} aria-label={`More ${name}`}>
        <Glyph name="plus" />
      </button>
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="sheet__body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="round" onClick={() => ref.current?.close()} aria-label="Close">
            <Glyph name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
