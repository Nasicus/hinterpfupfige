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

// the size slider, left to right: only the big ones → every Gemeinde (0)
export const POP_STEPS = [100000, 50000, 30000, 20000, 15000, 10000, 7500, 5000, 3000, 2000, 1000, 500, 0];
// the old levels: quick picks on the slider, and the default for settings saved before it
export const LEVEL_MIN_POP: Record<LevelId, number> = { cities: 20000, towns: 10000, villages: 3000, all: 0 };

const getCantonTowns = (canton: string) => {
  const c = CODES.indexOf(canton);
  return c < 0 ? T : T.filter(t => t.c === c);
};

export const getPool = (minPop: number, canton: string): Town[] => getCantonTowns(canton).filter(t => t.pop >= minPop);

// duels from before the slider: the top n by population
export function getLevelPool(level: LevelId, canton: string): Town[] {
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[1]; // a level removed since a duel was created: towns
  return getCantonTowns(canton).slice(0, lv.n);
}

// settings saved in a browser before the slider have a level instead
export const toMinPop = (saved: { minPop?: unknown; level?: unknown }) =>
  typeof saved.minPop === 'number' ? saved.minPop : LEVEL_MIN_POP[isLevel(saved.level) ? saved.level : 'towns'];

// a small canton may have nothing that big: the next step down that leaves at least one Gemeinde
export const fitMinPop = (minPop: number, canton: string) =>
  POP_STEPS.find(s => s <= minPop && getPool(s, canton).length > 0) ?? 0;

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
