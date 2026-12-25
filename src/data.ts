import type L from 'leaflet';
import raw from './data/towns.json';
import type { Pt } from './geo';

export type Town = { i: number; name: string; c: number; lat: number; lon: number; pop: number; seat?: string; also?: Pt[] };

// [name, canton index, lat, lon, population, village the pin sits on if it isn't named after the Gemeinde (seat), the other
// places a double name joins (also: Rapperswil for Rapperswil-Jona, whose pin is in Jona)], sorted by population desc. Names are unique.
export const T: Town[] = (raw.towns as [string, number, number, number, number, (string | null)?, number[][]?][]).map(([name, c, lat, lon, pop, seat, also], i) => ({
  i, name, c, lat, lon, pop, seat: seat ?? undefined, also: also?.map(([lat, lon]) => ({ lat, lon })),
}));
const SEATED = new Map(T.filter(t => t.seat).map(t => [t.name, t]));

// the village the pin sits on where it isn't the namesake one, so the question says what's scored. By name, as duel
// snapshots have no seat; only at today's pin: older snapshots can sit elsewhere.
export function getSeat(t: { name: string; lat: number; lon: number }) {
  const x = SEATED.get(t.name);
  return x && x.lat === t.lat && x.lon === t.lon ? x.seat : undefined;
}

// "Glarus Nord (Näfels)"
export function getPinName(t: { name: string; lat: number; lon: number }) {
  const seat = getSeat(t);
  return seat ? `${t.name} (${seat})` : t.name;
}
// canton index = BFS canton number - 1
export const CODES: string[] = raw.codes;
export const CNAMES: string[] = raw.cnames;
// the canton code to put after a town's name, '' where the name already ends in it (Roggwil BE)
export const getCodeToAdd = (name: string, c: number) => name.endsWith(' ' + CODES[c]) ? '' : CODES[c] ?? '';
export const DATA_YEAR: number = raw.year; // the Gemeinden as of that year

export type LevelId = 'cities' | 'towns' | 'villages' | 'all';

// the size slider, left to right: only the big ones → every Gemeinde (0)
export const POP_STEPS = [100000, 50000, 30000, 20000, 15000, 10000, 7500, 5000, 3000, 2000, 1000, 500, 0];
// quick picks on the slider
export const LEVEL_MIN_POP: Record<LevelId, number> = { cities: 20000, towns: 10000, villages: 3000, all: 0 };

const getCantonTowns = (canton: string) => {
  const c = CODES.indexOf(canton);
  return c < 0 ? T : T.filter(t => t.c === c);
};

export const getPool = (minPop: number, canton: string): Town[] => getCantonTowns(canton).filter(t => t.pop >= minPop);

// a small canton may have nothing that big: the next step down that leaves at least one Gemeinde
export const fitMinPop = (minPop: number, canton: string) =>
  POP_STEPS.find(s => s <= minPop && getPool(s, canton).length > 0) ?? 0;

// German names in every language
export const CANTON_OPTIONS = CODES.map((code, j) => ({ code, name: CNAMES[j] })).sort((a, b) => a.name.localeCompare(b.name, 'de'));

// first = default; light, noname and google have no url: MapLibre with our style, Google's tiles need a session (basemap.ts)
export const BASEMAPS: { id: string; label: string; url?: string; o?: L.TileLayerOptions }[] = [
  { id: 'light', label: 'pfuMpf' },
  { id: 'osm', label: 'OSM', url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    o: { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
  { id: 'google', label: 'Google' },
  { id: 'topo', label: 'swisstopo', url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    o: { maxZoom: 18, attribution: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>' } },
  { id: 'noname', label: 'NoName' },
];
