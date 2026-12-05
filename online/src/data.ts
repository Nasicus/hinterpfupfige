import raw from './data/towns.json';

export type Town = { i: number; name: string; c: number; lat: number; lon: number; pop: number };

// [name, canton index, lat, lon, population], sorted by population desc
export const T: Town[] = (raw.towns as [string, number, number, number, number][]).map(([name, c, lat, lon, pop], i) => ({
  i, name, c, lat, lon, pop,
}));
// canton index = BFS canton number - 1
export const CODES: string[] = raw.codes;
export const CNAMES: string[] = raw.cnames;

export type LevelId = 'cities' | 'towns' | 'villages' | 'all' | 'classics';
export type Level = { id: LevelId; label: string; n?: number; only?: Set<string> };
export const LEVELS: Level[] = [
  { id: 'cities', label: 'Cities', n: 30 },
  { id: 'towns', label: 'Towns', n: 120 },
  { id: 'villages', label: 'Villages', n: 400 },
  { id: 'all', label: 'All', n: Infinity },
  { id: 'classics', label: 'Classics', only: new Set(raw.classics) },
];

export function getPool(level: LevelId, canton: string): Town[] {
  const c = CODES.indexOf(canton);
  const p = c < 0 ? T : T.filter(t => t.c === c);
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[1];
  return lv.only ? p.filter(t => lv.only!.has(t.name)) : p.slice(0, lv.n);
}

export const CANTON_OPTIONS = CODES.map((code, j) => ({ code, name: CNAMES[j] })).sort((a, b) => a.name.localeCompare(b.name, 'de'));

export const BASEMAPS = [
  { id: 'topo', label: 'swisstopo', url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    o: { maxZoom: 18, attribution: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>' } },
  { id: 'osm', label: 'OSM', url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    o: { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
  { id: 'blank', label: 'No names', url: 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png',
    o: { subdomains: 'abcd', maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>' } },
];
