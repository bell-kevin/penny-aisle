import { useCallback, useEffect, useRef, useState } from 'react';
import { About } from './components/About.tsx';
import { AddPage } from './components/AddPage.tsx';
import { Glyph } from './components/bits.tsx';
import { CartPage, StoreCartPage, TwoStops } from './components/CartPage.tsx';
import { Home } from './components/Home.tsx';
import { ItemPage } from './components/ItemPage.tsx';
import { PlaceSheet } from './components/PlaceForm.tsx';
import { useArea } from './lib/area.ts';
import { refreshPlace } from './lib/place.ts';
import { activeCart, addCart, canSave, cartFromText, useSaved } from './lib/saved.ts';
import { shareWaiting } from './lib/share.ts';

const here = () => location.hash.slice(1);

function useRoute(): string {
  const [route, setRoute] = useState(here);
  useEffect(() => {
    const go = () => {
      setRoute(here());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  return route;
}

/** Opens a cart that someone sent as a link. It becomes a cart of your own, once. */
function takeCart(): string {
  if (!here().startsWith('c=')) return '';
  const cart = cartFromText(here().slice(2));
  if (cart) addCart(cart.name || 'Shared cart', cart.lines);
  location.replace('#cart');
  return cart ? `Added ${cart.name || 'the cart'} to your carts` : 'That cart link is damaged';
}
const arrived = takeCart();

export function App() {
  const s = useSaved();
  const area = useArea();
  const route = useRoute();
  const [place, setPlace] = useState(false);
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(arrived ? { text: arrived } : null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((text: string, undo?: () => void) => {
    setNote({ text, undo });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), undo ? 7000 : 4500);
  }, []);

  // Big letters make the tabs at the bottom taller. What sits above them has to know by how much.
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = tabs.current;
    if (!bar) return;
    const watch = new ResizeObserver(() => document.documentElement.style.setProperty('--under', `${bar.offsetHeight}px`));
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);

  const [path, search = ''] = route.split('?');
  const params = new URLSearchParams(search);

  useEffect(() => {
    const go = () => {
      const text = takeCart();
      if (text) toast(text);
    };
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [toast]);

  // Somebody who allowed their location once gets the stores around them each time they come back.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') void refreshPlace();
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  // Prices that couldn't be shared last time get another try once the store list is here.
  const { state, store } = area;
  const retried = useRef(false);
  useEffect(() => {
    if (state !== 'ready' || retried.current) return;
    retried.current = true;
    void shareWaiting(store);
  }, [state, store]);

  const items = activeCart(s).lines.length;
  const parts = path.split('/');
  const tab = parts[0] === 'cart' ? 'cart' : parts[0] === 'add' ? 'add' : 'prices';
  const inside = route !== '' && route !== 'cart' && parts[0] !== 'add';

  let page;
  if (parts[0] === 'item' && parts[1]) page = <ItemPage key={path} id={decodeURIComponent(parts[1])} area={area} />;
  else if (path === 'cart') page = <CartPage area={area} toast={toast} />;
  else if (path === 'cart/two') page = <TwoStops area={area} />;
  else if (parts[0] === 'cart' && parts[2]) page = <StoreCartPage id={parts[2]} area={area} />;
  else if (parts[0] === 'add') page = <AddPage key={route} area={area} params={params} toast={toast} />;
  else if (path === 'about') page = <About area={area} toast={toast} />;
  else page = <Home area={area} />;

  return (
    <>
      <header className="top">
        {inside ? (
          <button type="button" className="round" onClick={() => (history.length > 1 ? history.back() : (location.hash = ''))} aria-label="Back">
            <Glyph name="back" />
          </button>
        ) : (
          <a className="brand" href="#">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <use href="./icon.svg#mark" />
            </svg>
            Penny Aisle
          </a>
        )}
        <button type="button" className="where" onClick={() => setPlace(true)}>
          <Glyph name="pin" />
          {s.place ? s.place.name : 'Location'}
        </button>
      </header>
      {!canSave() && <p className="notice notice--top">This browser isn't keeping anything, so your prices will be gone when you close it. A normal window, not a private one, fixes that.</p>}
      {page}
      <footer className="foot">
        <a href="#about">How prices get here</a>
      </footer>
      <nav className="tabs" aria-label="Main" ref={tabs}>
        <a href="#" aria-current={tab === 'prices' ? 'page' : undefined}>
          <Glyph name="search" />
          Prices
        </a>
        <a href="#add" className="tabs__add" aria-current={tab === 'add' ? 'page' : undefined}>
          <span>
            <Glyph name="plus" />
          </span>
          Add prices
        </a>
        <a href="#cart" aria-current={tab === 'cart' ? 'page' : undefined}>
          <span className="tabs__cart">
            <Glyph name="cart" />
            {items > 0 && <b>{items}</b>}
          </span>
          Cart
        </a>
      </nav>
      <div className="toast" role="status">
        {note && (
          <div>
            {note.text}
            {note.undo && (
              <button
                type="button"
                onClick={() => {
                  note.undo?.();
                  setNote(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      {place && <PlaceSheet area={area} onClose={() => setPlace(false)} />}
    </>
  );
}
