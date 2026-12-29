import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { locate } from '../lib/place.ts';
import { change, saved, useSaved } from '../lib/saved.ts';
import type { Area } from '../lib/area.ts';
import { Glyph, Sheet, storeLine } from './bits.tsx';

async function findZip(zip: string): Promise<{ lat: number; lon: number } | null> {
  const res = await fetch(`./data/zip/${zip.slice(0, 2)}.json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(String(res.status));
  const hit = ((await res.json()) as Record<string, [number, number]>)[zip.slice(2)];
  return hit ? { lat: hit[0], lon: hit[1] } : null;
}

/** The phone's location, or a ZIP code. Either way the place stays in this browser. */
export function PlaceForm({ onDone }: { onDone?: () => void }) {
  const [zip, setZip] = useState('');
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState('');
  // A ZIP code typed while the browser is still asking about the location wins.
  const typed = useRef(false);

  async function go(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) return setProblem('A ZIP code has five digits.');
    typed.current = true;
    setBusy(true);
    try {
      const at = await findZip(zip);
      if (!at) setProblem(`No stores listed for ${zip}. Try a ZIP code next to it.`);
      else {
        change(() => ({ place: { name: zip, ...at } }));
        onDone?.();
      }
    } catch {
      setProblem("That didn't load. Check your connection and try again.");
    }
    setBusy(false);
  }

  async function find() {
    typed.current = false;
    setFinding(true);
    setProblem('');
    const wrong = await locate(() => !typed.current);
    setFinding(false);
    if (typed.current) return;
    if (wrong) setProblem(wrong);
    else onDone?.();
  }

  return (
    <form className="place" onSubmit={go} noValidate>
      <button type="button" className="button place__here" onClick={() => void find()} disabled={finding}>
        <Glyph name="pin" />
        {finding ? 'Finding you...' : 'Use my location'}
      </button>
      <p className="hint">Your exact location stays on this device.</p>
      {problem && (
        <p id="place-problem" className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="place__zip">
        <label className="field">
          <span className="quiet-text">ZIP code</span>
          <input
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            placeholder="Or your ZIP code"
            value={zip}
            aria-invalid={!!problem && zip !== ''}
            aria-describedby={problem ? 'place-problem' : undefined}
            onChange={(e) => {
              setZip(e.target.value.replace(/\D/g, ''));
              setProblem('');
            }}
          />
        </label>
        <button className="button button--quiet" disabled={busy}>
          Show stores
        </button>
      </div>
    </form>
  );
}

const SHOW = 12;

export function PlaceSheet({ area, onClose }: { area: Area; onClose: () => void }) {
  const s = useSaved();
  const [all, setAll] = useState(false);
  const listed = area.stores.filter((x) => x.far !== null);
  const skipped = s.skip.map((id) => area.store(id)).filter((x) => x !== undefined);
  return (
    <Sheet title="Where you shop" onClose={onClose}>
      <PlaceForm />
      <fieldset className="chips">
        <legend>How far you'd go</legend>
        {[5, 10, 25].map((r) => (
          <button key={r} type="button" aria-pressed={s.radius === r} onClick={() => change(() => ({ radius: r }))}>
            {r} miles
          </button>
        ))}
      </fieldset>
      {s.place && (
        <>
          <h3>
            {listed.length} {listed.length === 1 ? 'store' : 'stores'} within {s.radius} miles
          </h3>
          <p className="hint">Leave out the ones you never go to.</p>
          <ul className="checks">
            {[...(all ? listed : listed.slice(0, SHOW)), ...skipped].map((x) => (
              <li key={x.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!s.skip.includes(x.id)}
                    onChange={(e) => {
                      const skip = saved().skip.filter((id) => id !== x.id);
                      change(() => ({ skip: e.target.checked ? skip : [...skip, x.id] }));
                    }}
                  />
                  <span>
                    <strong>{x.name}</strong>
                    <small>{storeLine(x)}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {!all && listed.length > SHOW && (
            <button type="button" className="button button--quiet wide" onClick={() => setAll(true)}>
              Show all {listed.length}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
