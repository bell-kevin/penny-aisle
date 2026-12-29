import { useState } from 'react';
import type { FormEvent } from 'react';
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

/** ZIP code or location. Either way the place stays in this browser. */
export function PlaceForm({ onDone }: { onDone?: () => void }) {
  const [zip, setZip] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function go(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) return setProblem('A ZIP code has five digits.');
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

  function locate() {
    if (!navigator.geolocation) return setProblem("This browser can't share a location. Type a ZIP code instead.");
    setBusy(true);
    setProblem('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // About half a mile is close enough to sort stores by, so that is all that is kept.
        const round = (n: number) => Math.round(n * 100) / 100;
        change(() => ({ place: { name: 'Near you', lat: round(coords.latitude), lon: round(coords.longitude) } }));
        setBusy(false);
        onDone?.();
      },
      () => {
        setBusy(false);
        setProblem('Your location is switched off for this site. Type a ZIP code instead.');
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <form className="place" onSubmit={go} noValidate>
      <div className="place__zip">
        <label className="field">
          <Glyph name="pin" />
          <span className="quiet-text">ZIP code</span>
          <input
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            placeholder="ZIP code"
            value={zip}
            aria-invalid={!!problem}
            aria-describedby={problem ? 'zip-problem' : undefined}
            onChange={(e) => {
              setZip(e.target.value.replace(/\D/g, ''));
              setProblem('');
            }}
          />
        </label>
        <button className="button" disabled={busy}>
          Show stores
        </button>
      </div>
      {problem && (
        <p id="zip-problem" className="problem" role="alert">
          {problem}
        </p>
      )}
      <button type="button" className="link" onClick={locate} disabled={busy}>
        Use my location
      </button>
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
