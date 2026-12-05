import type L from 'leaflet';
import raw from './data/towns.json';

export type Town = { i: number; name: string; c: number; lat: number; lon: number; pop: number };

// [name, canton index, lat, lon, population], sorted by population desc
export const T: Town[] = (raw.towns as [string, number, number, number, number][]).map(([name, c, lat, lon, pop], i) => ({
  i, name, c, lat, lon, pop,
}));
// canton index = BFS canton number - 1
export const CODES: string[] = raw.codes;
export const CNAMES: string[] = raw.cnames;

export type LevelId = 'cities' | 'towns' | 'villages' | 'all';
export type Level = { id: LevelId; n: number };
export const LEVELS: Level[] = [
  { id: 'cities', n: 30 },
  { id: 'towns', n: 120 },
  { id: 'villages', n: 400 },
  { id: 'all', n: Infinity },
];

export const isLevel = (v: unknown): v is LevelId => LEVELS.some(l => l.id === v);

export function getPool(level: LevelId, canton: string): Town[] {
  const c = CODES.indexOf(canton);
  const p = c < 0 ? T : T.filter(t => t.c === c);
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[1]; // a level removed since a duel was created: towns
  return p.slice(0, lv.n);
}

// German names in every language, like the town names
export const CANTON_OPTIONS = CODES.map((code, j) => ({ code, name: CNAMES[j] })).sort((a, b) => a.name.localeCompare(b.name, 'de'));

// first = default; google: no url, its tiles need a session (basemap.ts)
export const BASEMAPS: { id: string; label: string; url?: string; o?: L.TileLayerOptions }[] = [
  { id: 'osm', label: 'OSM', url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    o: { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
  { id: 'google', label: 'Google' },
  { id: 'topo', label: 'swisstopo', url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    o: { maxZoom: 18, attribution: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>' } },
];
