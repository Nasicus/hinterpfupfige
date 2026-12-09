import L from 'leaflet';
import { BASEMAPS } from './data';

// not a secret: restricted to our domains and the Map Tiles API, in its own billed Cloud project
const GOOGLE_KEY = 'AIzaSyA9yJcjTJCSRFvWwWmw3DGGbCG0h3tccVk';
const SESSION_KEY = 'hp:gsession';
const STYLE_VERSION = 1; // bump when STYLES change, cached sessions carry the old style

// calm roadmap: no shops, transit or road shields
const STYLES = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];

type CachedSession = { session: string; expiry: number; v: number; hiDpi: boolean };

// a session lives two weeks; reuse it instead of creating one per visit
async function getGoogleSession() {
  const hiDpi = devicePixelRatio > 1;
  const cached = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as CachedSession | null;
  if (cached?.v === STYLE_VERSION && cached.hiDpi === hiDpi && cached.expiry * 1000 > Date.now() + 3_600_000) {
    return { session: cached.session, cached: true };
  }
  const res = await fetch(`https://tile.googleapis.com/v1/createSession?key=${GOOGLE_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // German labels like most of the game's town names; 2x + highDpi keeps labels normal-sized but sharp on retina
    body: JSON.stringify({ mapType: 'roadmap', language: 'de', region: 'CH', styles: STYLES, ...(hiDpi && { scale: 'scaleFactor2x', highDpi: true }) }),
  });
  if (!res.ok) throw new Error(`Map Tiles createSession: ${res.status}`);
  const s = await res.json();
  localStorage.setItem(SESSION_KEY, JSON.stringify({ session: s.session, expiry: Number(s.expiry), v: STYLE_VERSION, hiDpi }));
  return { session: s.session as string, cached: false };
}

async function getGoogleCopyright(session: string, map: L.Map) {
  const b = map.getBounds();
  const q = new URLSearchParams({
    session, key: GOOGLE_KEY, zoom: String(Math.round(map.getZoom())),
    north: String(b.getNorth()), south: String(b.getSouth()), east: String(b.getEast()), west: String(b.getWest()),
  });
  const res = await fetch(`https://tile.googleapis.com/tile/v1/viewport?${q}`);
  return res.ok ? ((await res.json()).copyright as string) : 'Google';
}

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

// Shows a basemap and returns its cleanup. onFail: Google's session or tiles got rejected (daily quota used up, key
// changed), or the light map can't draw (no WebGL2) or load; the caller switches to another map.
export function attachBasemap(map: L.Map, id: string, onFail: () => void) {
  let layer: L.Layer | null = null;
  let logo: L.Control | null = null;
  let copyright = '';
  let cancelled = false;
  let session = '';
  const b = BASEMAPS.find(x => x.id === id) ?? BASEMAPS[0];

  if (b.id === 'light') showLight().catch(handleFail);
  else if (b.url) layer = L.tileLayer(b.url, b.o).addTo(map);
  else getGoogleSession().then(showGoogle, handleFail);

  return () => {
    cancelled = true;
    removeGoogle();
    layer?.remove();
  };

  function showGoogle({ session: s, cached }: { session: string; cached: boolean }) {
    if (cancelled) return;
    removeGoogle();
    layer?.remove();
    session = s;
    layer = L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${s}&key=${GOOGLE_KEY}`, { maxZoom: 18 })
      .once('tileerror', () => {
        localStorage.removeItem(SESSION_KEY);
        // a cached session can go stale before its expiry: one fresh session before giving up
        if (cached) getGoogleSession().then(showGoogle, handleFail);
        else handleFail(new Error('Map Tiles: tile rejected'));
      })
      .addTo(map);
    // a control in the attribution's corner stacks above it, so the logo never covers the copyright (policy)
    logo = new L.Control({ position: 'bottomright' });
    logo.onAdd = () => Object.assign(L.DomUtil.create('img', 'gmaps-logo'), { src: '/google-maps-logo.svg', alt: 'Google Maps' });
    logo.addTo(map);
    map.on('moveend', updateCopyright);
    updateCopyright();
  }

  // MapLibre, about 470 KB gzipped with its worker, only loads for this map
  async function showLight() {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('Light map: no WebGL2');
    const [{ maplibreGL }, { setWorkerUrl }, { default: workerUrl }, { LIGHT_STYLE, LIGHT_ATTRIBUTION }] = await Promise.all([
      import('@maplibre/maplibre-gl-leaflet'), import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
      import('./lightstyle'), import('maplibre-gl/dist/maplibre-gl.css'),
    ]);
    if (cancelled) return;
    setWorkerUrl(workerUrl); // MapLibre looks for its worker next to its own module, which bundling moves
    const light = maplibreGL({ style: LIGHT_STYLE, attributionControl: { customAttribution: LIGHT_ATTRIBUTION } });
    layer = light.addTo(map);
    // until the first view is drawn, an error means OpenFreeMap or its fonts can't be reached; later ones are single tiles.
    // Without swisstopo's relief the map still works.
    let drawn = false;
    const gl = light.getMaplibreMap();
    gl.once('idle', () => (drawn = true));
    gl.on('error', e => { if (!drawn && (e as { sourceId?: string }).sourceId !== 'relief') handleFail(e.error); });
  }

  function handleFail(e: unknown) {
    if (cancelled) return;
    console.warn(e);
    onFail();
  }

  function removeGoogle() {
    map.off('moveend', updateCopyright);
    if (copyright) map.attributionControl.removeAttribution(copyright);
    copyright = '';
    logo?.remove();
    logo = null;
  }

  function updateCopyright() {
    getGoogleCopyright(session, map).then(c => {
      if (cancelled || !logo) return;
      if (copyright) map.attributionControl.removeAttribution(copyright);
      copyright = escapeHtml(c);
      map.attributionControl.addAttribution(copyright);
    }, () => {});
  }
}
