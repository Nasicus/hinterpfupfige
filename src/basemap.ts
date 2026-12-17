import L from 'leaflet';
import type { Map as GlMap } from 'maplibre-gl';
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

let lightLayer: Promise<L.MaplibreGL> | null = null;
let lightGl: GlMap | null = null; // once its style has loaded
let hiddenLabels: string[] = [];
let noName = false;
let webgl2: boolean | null = null;
// Leaflet's zoom-animation element, which the plugin listens on
const getProxy = (map: L.Map) => (map as L.Map & { _proxy: HTMLElement })._proxy;

// probed once and released right away: a live probe per round would pile up contexts until the browser evicts MapLibre's
function hasWebGL2() {
  if (webgl2 !== null) return webgl2;
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return (webgl2 = !!gl);
}

// MapLibre, about 470 KB gzipped with its worker, only loads for the light map. One instance serves every game: a new
// one per round blinks while WebGL, its worker and the style start up, so between Leaflet maps it only moves its canvas.
async function createLight() {
  const [{ MaplibreGL }, { setWorkerUrl }, { default: workerUrl }, { LIGHT_STYLE, LIGHT_ATTRIBUTION }] = await Promise.all([
    import('@maplibre/maplibre-gl-leaflet'), import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
    import('./lightstyle'), import('maplibre-gl/dist/maplibre-gl.css'),
  ]);
  setWorkerUrl(workerUrl); // MapLibre looks for its worker next to its own module, which bundling moves
  // the plugin creates its MapLibre in onAdd and destroys it in onRemove
  const Kept: new (o: L.LeafletMaplibreGLOptions) => L.MaplibreGL = MaplibreGL.extend({
    onAdd(map: L.Map) {
      if (!this._glMap) return MaplibreGL.prototype.onAdd.call(this, map);
      map.getPane(this.getPaneName())!.appendChild(this._container);
      this._zooming = false;
      L.DomUtil.setTransform(this._glMap._actualCanvas, L.point(0, 0), 1); // the last game may have ended mid-zoom
      this._resizeContainer();
      this._glMap.resize();
      this._update();
      if (map.options.zoomAnimation) L.DomEvent.on(getProxy(map), L.DomUtil.TRANSITION_END, this._transitionEnd, this);
    },
    onRemove(map: L.Map) {
      const proxy = getProxy(map); // gone already when the whole map is being removed
      if (proxy) L.DomEvent.off(proxy, L.DomUtil.TRANSITION_END, this._transitionEnd, this);
      this._container.remove();
    },
  });
  return new Kept({
    style: LIGHT_STYLE, attributionControl: { customAttribution: LIGHT_ATTRIBUTION },
    // at the default 5, searching zoomed in evicts the home view's tiles, and the next town flies out onto a bare map
    maxTileCacheZoomLevels: 15,
  });
}

// The game's markers name these towns; the light map's own label for a merged Gemeinde would repeat it.
export function hideGemeindeLabels(names: string[]) {
  hiddenLabels = names;
  lightGl?.setGlobalStateProperty('hidden', names);
}

// Shows a basemap and returns its cleanup. onFail: Google's session or tiles got rejected (daily quota used up, key
// changed), or the light map can't draw (no WebGL2) or load.
export function attachBasemap(map: L.Map, id: string, onFail: () => void) {
  let layer: L.Layer | null = null;
  let logo: L.Control | null = null;
  let copyright = '';
  let cancelled = false;
  let session = '';
  const b = BASEMAPS.find(x => x.id === id) ?? BASEMAPS[0];

  if (b.id === 'light' || b.id === 'noname') showLight(b.id === 'noname').catch(handleFail);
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

  async function showLight(hideNames: boolean) {
    if (!hasWebGL2()) throw new Error('Light map: no WebGL2');
    noName = hideNames;
    lightLayer ??= createLight().catch(e => { lightLayer = null; throw e; });
    const light = await lightLayer;
    if (cancelled) return;
    const fresh = !light.getMaplibreMap();
    layer = light.addTo(map);
    lightGl?.setGlobalStateProperty('noname', noName);
    if (!fresh) return;
    // until the first view is drawn, an error means OpenFreeMap or its fonts can't be reached; later ones are single tiles.
    // Without swisstopo's relief the map still works.
    let settled = false;
    const gl = light.getMaplibreMap();
    // again after a lost WebGL context (phones, after a while in the background): its style is rebuilt with a fresh state
    gl.on('style.load', () => {
      lightGl = gl;
      gl.setGlobalStateProperty('hidden', hiddenLabels);
      gl.setGlobalStateProperty('noname', noName);
    });
    gl.on('webglcontextlost', () => (lightGl = null));
    gl.once('idle', () => (settled = true));
    gl.on('error', e => {
      if (settled || (e as { sourceId?: string }).sourceId === 'relief') return;
      settled = true;
      lightLayer = null; // picking it again starts over
      lightGl = null;
      light.once('remove', () => gl.remove()); // Kept.onRemove keeps it, a broken one has to go
      handleFail(e.error);
    });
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
