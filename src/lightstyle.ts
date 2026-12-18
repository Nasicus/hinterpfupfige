import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { T } from './data';

// Our own calm map: Google's 2024 palette without its POIs, shields and transit, hamlets only from Leaflet zoom 14.
// OpenMapTiles schema from OpenFreeMap (free, no key, no request limit), relief from swisstopo (Switzerland only).
// MapLibre zoom = Leaflet zoom - 1.

export const LIGHT_ATTRIBUTION = '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org">OpenMapTiles</a> ' +
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://www.swisstopo.admin.ch">swisstopo</a>';

const C = {
  land: '#d2f8e1', wood: '#bbf0d0', urban: '#f6f6f4', rock: '#ece8dc', ice: '#f7fbfb', relief: '#4f6d79',
  water: '#8fd9ed', waterText: '#3d8db0', road: '#7f8ea0', roadMid: '#8e9cad', roadMinor: '#aab6c3', roadFill: '#ffffff',
  canton: '#6b7680', country: '#5f6870', text: '#303030', textSoft: '#444444', countryText: '#7a7f84', quarterText: '#6d7277',
};

// German where OSM has it (Oberhofen am Thunersee, not Oberhofen; Mailand), like most town names in the game. Local where
// the game uses the local name (Genève, Delémont) or OSM's German one is historic (Tschamboss): checked against all Gemeinden.
const LOCAL_NAMES = ['Bulle', 'Buseno', 'Chalais', 'Chamoson', 'Chippis', 'Courgevaux', 'Delémont', 'Evilard', 'Faoug', 'Fribourg',
  'Genève', 'Grimisuat', 'Gruyères', 'Lens', 'Mesocco', 'Meyriez', 'Minusio', 'Moutier', 'Nendaz', 'Neuchâtel', 'Pierrafortscha',
  'Porrentruy', 'Sagogn', 'Samedan', 'Sembrancher', 'Sierre', 'Sion', 'Sommeri'];
// Villages that OSM tags with their Gemeinde's Wikidata item, which OpenFreeMap turns into name:de: Mümliswil and
// Ramiswil would both read Mümliswil-Ramiswil, a few km apart. Found with Overpass (CH places sharing a wikidata id) and
// checked in the tiles.
const OWN_NAMES = ['Brot-Dessus', 'Chambésy', 'Contra', 'Davesco', 'Envy', 'Eppenberg', 'Feldbrunnen', 'Fischbach', 'Flamatt',
  'Friedlisberg', 'Hasliberg Goldern', 'Hasliberg Hohfluh', 'Hasliberg Reuti', 'Hasliberg Wasserwendi', 'Hofstetten SO',
  'La Mothe', 'Mariastein', 'Metzerlen', 'Möriken AG', 'Mümliswil', 'Nuglar', 'Nussberg', 'Oberschlatt', 'Plamboz', 'Pregny',
  'Ramiswil', 'Romainmôtier', 'Rudolfstetten', 'Soragno', 'St. Pantaleon', 'Sulz', 'Tenero', 'Unterschlatt', 'Vechigen Dorf',
  'Vugelles', 'Wildegg', 'Wöschnau', 'Wünnewil'];
const NAME: ExpressionSpecification =
  ['match', ['get', 'name'], [...LOCAL_NAMES, ...OWN_NAMES], ['get', 'name'], ['coalesce', ['get', 'name:de'], ['get', 'name']]];
const HALO = { 'text-halo-color': 'rgba(255,255,255,0.95)', 'text-halo-width': 1.5 };

const interpolate = (...stops: (number | ExpressionSpecification)[]) =>
  ['interpolate', ['linear'], ['zoom'], ...stops] as ExpressionSpecification;
const filterRoads = (classes: string[]): ExpressionSpecification =>
  ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']];
const excludeNameWith = (word: string): ExpressionSpecification => ['!', ['in', word, ['downcase', ['to-string', ['get', 'name']]]]];
// Gemeinden without an OSM place of their name near the pin, mostly merged ones named after a valley or region (Surses
// at Tinizong, Hautemorges at Apples; has_namesake in build-data.py): their name goes under the seat's, which stays.
const UNLABELED = {
  type: 'FeatureCollection' as const,
  features: T.filter(t => t.unlabeled).map(t => ({
    type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [t.lon, t.lat] }, properties: { name: t.name, pop: t.pop },
  })),
};

// under the seat's label, else above; listed before OSM's labels, so those are placed first and stay.
// Not while a game marker names the town (hideGemeindeLabels).
const GEMEINDE_LABEL: LayerSpecification = {
  id: 'gemeinde', type: 'symbol', source: 'unlabeled', minzoom: 9, filter: ['!', ['in', ['get', 'name'], ['global-state', 'hidden']]],
  layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': interpolate(9, 12, 14, 14), 'text-padding': 3,
    'text-variable-anchor-offset': ['top', [0, 1.4], 'bottom', [0, -1.4]] },
  paint: { 'text-color': C.textSoft, ...HALO },
};

// the NoName map (basemap.ts): the same map without any text
const hideForNoName = (l: LayerSpecification): LayerSpecification =>
  l.type === 'symbol' ? { ...l, layout: { ...l.layout, visibility: ['case', ['global-state', 'noname'], 'none', 'visible'] } } : l;

// swisstopo luminosity runs from -15 (deep shade) to -1
const getShadeOpacity = (k: number): ExpressionSpecification => ['*', ['-', 0, ['get', 'luminosity']], k];

// a slate line when zoomed out, a white road with a slate casing from Leaflet zoom 12
function makeRoad(id: string, classes: string[], minzoom: number, color: string, casing: number[], fill: number[]): LayerSpecification[] {
  return [
    { id: id + '-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: filterRoads(classes),
      layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': color, 'line-width': interpolate(...casing) } },
    { id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10.5, filter: filterRoads(classes),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': C.roadFill, 'line-width': interpolate(...fill), 'line-opacity': interpolate(10.5, 0, 11.5, 1) } },
  ];
}

export const LIGHT_STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  state: { hidden: { default: [] }, noname: { default: false } },
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    relief: { type: 'vector', url: 'https://vectortiles.geo.admin.ch/tiles/ch.swisstopo.relief.vt/v1.0.0/tiles.json' },
    unlabeled: { type: 'geojson', data: UNLABELED },
  },
  layers: ([
    { id: 'land', type: 'background', paint: { 'background-color': C.land } },
    { id: 'rock', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['rock', 'sand'], true, false],
      paint: { 'fill-color': C.rock } },
    { id: 'ice', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': C.ice } },
    // not suburb/quarter: those are whole districts, forests included
    { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse',
      filter: ['match', ['get', 'class'], ['residential', 'commercial', 'industrial', 'retail', 'railway'], true, false],
      paint: { 'fill-color': C.urban, 'fill-opacity': interpolate(6, 0.5, 9, 1) } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': C.wood } },
    { id: 'relief', type: 'fill', source: 'relief', 'source-layer': 'hillshade', filter: ['<', ['get', 'luminosity'], 0],
      paint: { 'fill-color': C.relief, 'fill-antialias': false,
        // swisstopo's z12 tiles (Leaflet 13) add the in-between shade levels: up to 3× darker in the Mittelland hills.
        // step, not interpolate: each tile keeps its own zoom's opacity, so z11 tiles don't go pale while z12 loads.
        'fill-opacity': ['step', ['zoom'], getShadeOpacity(0.008), 7, getShadeOpacity(0.00725), 8, getShadeOpacity(0.0065),
          9, getShadeOpacity(0.00575), 10, getShadeOpacity(0.005), 11, getShadeOpacity(0.0045), 12, getShadeOpacity(0.0022),
          13, getShadeOpacity(0.002)] } },
    { id: 'river', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 8,
      filter: ['all', ['match', ['get', 'class'], ['river', 'canal'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
      paint: { 'line-color': C.water, 'line-width': interpolate(8, 0.8, 12, 2, 15, 4) } },
    { id: 'stream', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 12, filter: ['==', ['get', 'class'], 'stream'],
      paint: { 'line-color': C.water, 'line-width': 1 } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': C.water } },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 15, paint: { 'fill-color': '#e8e9ed' } },

    ...makeRoad('minor', ['minor'], 11, C.roadMinor, [11, 0.5, 13, 1.5, 16, 9], [12, 0.6, 16, 7]),
    ...makeRoad('service', ['service'], 13, C.roadMinor, [13, 0.6, 16, 6], [13, 0.4, 16, 4]),
    ...makeRoad('mid', ['secondary', 'tertiary'], 9, C.roadMid, [9, 0.5, 11, 1.2, 16, 12], [11, 0.4, 16, 10]),
    ...makeRoad('main', ['primary', 'trunk'], 7, C.road, [7, 0.5, 10, 1.3, 12, 2.6, 16, 14], [11, 0.6, 16, 12]),
    ...makeRoad('motorway', ['motorway'], 5, C.road, [5, 0.6, 10, 1.7, 12, 3, 16, 15], [11, 1, 16, 13]),

    { id: 'canton', type: 'line', source: 'omt', 'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': C.canton, 'line-dasharray': [2, 2], 'line-width': interpolate(6, 0.8, 12, 1.4) } },
    { id: 'country', type: 'line', source: 'omt', 'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': C.country, 'line-width': interpolate(4, 1, 12, 2) } },

    // first = lowest label priority. A few tiny Gemeinden are only a hamlet in OSM (Cerentino, Buseno)
    { id: 'hamlet', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 13, filter: ['==', ['get', 'class'], 'hamlet'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': interpolate(13, 11, 16, 13), 'text-padding': 3 },
      paint: { 'text-color': C.quarterText, ...HALO } },
    // big lakes come as centrelines, small ones as points
    { id: 'lake-label-line', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 7, filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': interpolate(7, 11, 12, 14), 'symbol-placement': 'line', 'text-letter-spacing': 0.1 },
      paint: { 'text-color': C.waterText, ...HALO } },
    // small lakes come as points from Leaflet 15, like old-town fountains (class 'lake' too)
    { id: 'lake-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 9,
      filter: ['all', ['==', ['geometry-type'], 'Point'], ...['brunnen', 'fontaine', 'fontana'].map(excludeNameWith)],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': interpolate(9, 11, 12, 13) },
      paint: { 'text-color': C.waterText, ...HALO } },
    // city districts (Oerlikon, Altstetten), not Zürich's numbered Kreise
    { id: 'quarter', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 11,
      filter: ['all', ['match', ['get', 'class'], ['suburb', 'quarter'], true, false], ['!', ['in', 'Kreis ', NAME]]],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': interpolate(11, 11, 14, 13), 'text-padding': 3 },
      paint: { 'text-color': C.quarterText, ...HALO } },
    GEMEINDE_LABEL,
    { id: 'village', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 9, filter: ['==', ['get', 'class'], 'village'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': interpolate(9, 12, 14, 14), 'text-padding': 3 },
      paint: { 'text-color': C.textSoft, ...HALO } },
    { id: 'town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 7, filter: ['==', ['get', 'class'], 'town'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': interpolate(7, 12, 12, 15), 'text-padding': 3 },
      paint: { 'text-color': C.text, ...HALO } },
    { id: 'city', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, filter: ['==', ['get', 'class'], 'city'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Bold'], 'text-size': interpolate(5, 12, 12, 18) },
      paint: { 'text-color': C.text, ...HALO } },
    { id: 'country-label', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 9, filter: ['==', ['get', 'class'], 'country'],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-transform': 'uppercase', 'text-letter-spacing': 0.15 },
      paint: { 'text-color': C.countryText, ...HALO } },
  ] satisfies LayerSpecification[]).map(hideForNoName),
};
