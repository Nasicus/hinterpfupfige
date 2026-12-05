import L from 'leaflet';
import { BASEMAPS } from './data';

// not a secret: restricted to our domains and the Map Tiles API, in its own billed Cloud project (Firebase stays on Spark)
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
  if (cached?.v === STYLE_VERSION && cached.hiDpi === hiDpi && cached.expiry * 1000 > Date.now() + 3_600_000) return cached.session;
  const res = await fetch(`https://tile.googleapis.com/v1/createSession?key=${GOOGLE_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // German labels like the game's town names; 2x + highDpi keeps labels normal-sized but sharp on retina
    body: JSON.stringify({ mapType: 'roadmap', language: 'de', region: 'CH', styles: STYLES, ...(hiDpi && { scale: 'scaleFactor2x', highDpi: true }) }),
  });
  if (!res.ok) throw new Error(`Map Tiles createSession: ${res.status}`);
  const s = await res.json();
  localStorage.setItem(SESSION_KEY, JSON.stringify({ session: s.session, expiry: Number(s.expiry), v: STYLE_VERSION, hiDpi }));
  return s.session as string;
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

// Shows a basemap and returns its cleanup. Google falls back to OSM when its session can't be created or its tiles
// get rejected (daily quota used up, expired session, key changed).
export function attachBasemap(map: L.Map, id: string) {
  let layer: L.Layer | null = null;
  let logo: L.Control | null = null;
  let copyright = '';
  let cancelled = false;
  let session = '';
  const b = BASEMAPS.find(x => x.id === id) ?? BASEMAPS[0];

  if (b.url) layer = L.tileLayer(b.url, b.o).addTo(map);
  else getGoogleSession().then(showGoogle).catch(showFallback);

  return () => {
    cancelled = true;
    removeGoogle();
    layer?.remove();
  };

  function showGoogle(s: string) {
    if (cancelled) return;
    session = s;
    layer = L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${s}&key=${GOOGLE_KEY}`, { maxZoom: 18 })
      .once('tileerror', () => {
        localStorage.removeItem(SESSION_KEY);
        showFallback(new Error('Map Tiles: tile rejected'));
      })
      .addTo(map);
    // a control in the attribution's corner stacks above it, so the logo never covers the copyright (policy)
    logo = new L.Control({ position: 'bottomright' });
    logo.onAdd = () => Object.assign(L.DomUtil.create('img', 'gmaps-logo'), { src: '/google-maps-logo.svg', alt: 'Google Maps' });
    logo.addTo(map);
    map.on('moveend', updateCopyright);
    updateCopyright();
  }

  function showFallback(e: unknown) {
    if (cancelled) return;
    console.warn(e);
    removeGoogle();
    layer?.remove();
    const osm = BASEMAPS.find(x => x.id === 'osm')!;
    layer = L.tileLayer(osm.url!, osm.o).addTo(map);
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
