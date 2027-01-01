import { useState } from 'react';
import { streetWords } from '../engine/street.ts';
import type { Area, Store } from '../lib/area.ts';
import { likely } from '../lib/choices.ts';
import { change, id as newId, useSaved } from '../lib/saved.ts';
import { Glyph, Sheet, storeLine } from './bits.tsx';

export function StoreSheet({ area, onClose, onPick }: { area: Area; onClose: () => void; onPick: (id: string) => void }) {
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
