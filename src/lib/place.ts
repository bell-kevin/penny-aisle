import { change, saved } from './saved.ts';

/** The name of a place that came from the phone. One that was typed in is named after its ZIP code. */
const NEAR = 'Near you';
const FRESH = 10 * 60 * 1000;

/** About half a mile is close enough to sort stores by, so that is all that is kept. */
const round = (n: number) => Math.round(n * 100) / 100;

let checked = 0;
let asking = false;

/** Finds the phone and keeps the spot if it is still wanted by then. Answers with the browser's error code, or 0. */
function find(wanted: () => boolean): Promise<number> {
  asking = true;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        asking = false;
        if (wanted()) {
          checked = Date.now();
          const [lat, lon] = [round(coords.latitude), round(coords.longitude)];
          const old = saved().place;
          if (old?.name !== NEAR || old.lat !== lat || old.lon !== lon) change(() => ({ place: { name: NEAR, lat, lon } }));
        }
        resolve(0);
      },
      (e) => {
        asking = false;
        resolve(e.code);
      },
      { timeout: 10000, maximumAge: FRESH / 2 },
    );
  });
}

/** Some browsers say nothing while their question about location is left open. */
const NO_ANSWER = 4;
const silence = () => new Promise<number>((resolve) => setTimeout(resolve, 15000, NO_ANSWER));

/**
 * Asks for the location. Only for a tap: a page that asks by itself gets
 * refused. Answers with what went wrong, or ''. A late yes still counts, as
 * long as it's wanted by then.
 */
export async function locate(wanted: () => boolean): Promise<string> {
  if (!navigator.geolocation) return "This browser can't share a location. Type your ZIP code instead.";
  const code = await Promise.race([find(wanted), silence()]);
  if (code === 0) return '';
  if (code === NO_ANSWER) return 'Your browser is asking whether this site may see your location. Allow it there, or type your ZIP code.';
  if (code === 1) return "Your browser didn't share your location. Type your ZIP code, or allow location for this site in the browser's settings.";
  return "Your location couldn't be found just now. Try again, or type your ZIP code.";
}

/** A ZIP code stays as it is, and while somebody is typing in prices, the store they are at must not change. */
const mayMove = () => saved().place?.name === NEAR && !location.hash.startsWith('#add');

/** Brings a place that came from the phone up to date. Never asks: it only looks where the browser already allows it. */
export async function refreshPlace() {
  if (!mayMove() || Date.now() - checked < FRESH || !navigator.geolocation || !navigator.permissions) return;
  try {
    const { state } = await navigator.permissions.query({ name: 'geolocation' });
    if (state === 'granted' && !asking) await find(mayMove);
  } catch {
    /* a browser that can't say whether it is allowed isn't asked */
  }
}
