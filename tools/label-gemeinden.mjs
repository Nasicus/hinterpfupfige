#!/usr/bin/env node
// Writes src/data/labels.json for the light map (lightstyle.ts) from what OpenFreeMap's tiles really show:
// - pins: the city, town or village label that names a Gemeinde at its pin (where clicking gives full points), by feature
//   id, with the Gemeinde and the tile zoom the label first comes in. Its name, its name and more ('Küssnacht am Rigi') or
//   a part of it ('Jona' for Rapperswil-Jona) count. Other longer names don't: 'Oberbözberg' leaves Kirchbözberg as likely.
//   Hamlets don't either, they only show from Leaflet 14.
// - longer: the pin labels that read its name and more, by feature id: the map shows the Gemeinde's name there.
// - own: the Gemeinden without such a label, with the zoom their own label shows from: the tile zoom that first has a
//   village near the pin, so it comes with the villages around it instead of naming small Gemeinden further out.
// build-data.py runs it; run it again when OpenFreeMap's labels change.
// Usage: node tools/label-gemeinden.mjs [--dry]
import fs from 'node:fs';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const TOWNS = new URL('../src/data/towns.json', import.meta.url);
const LABELS = new URL('../src/data/labels.json', import.meta.url);
const ZOOMS = [9, 10, 11, 12, 13]; // MapLibre zoom = tile zoom
const RADIUS_KM = 0.5; // geo.ts: full points

const { towns } = JSON.parse(fs.readFileSync(TOWNS));
const was = fs.existsSync(LABELS) ? JSON.parse(fs.readFileSync(LABELS)) : { own: {}, pins: [] };
const tpl = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];

const byZoom = await Promise.all(ZOOMS.map(z => getPlaces(z, towns)));
const places = byZoom.at(-1);
const shown = byZoom.map(found => new Set(found.map(p => p.id)));
const pins = new Map();
const own = {};
const longer = [];
for (const t of towns) {
  const [name, , lat, lon, pop] = t;
  const p = getPinPlace(t);
  if (!p) own[name] = getOwnLabelZoom(lat, lon, pop);
  // one label for two Gemeinden would break the style's match: the bigger one's, towns are sorted by population
  else if (!pins.has(p.id)) {
    pins.set(p.id, [p.id, name, ZOOMS[shown.findIndex(ids => ids.has(p.id))]]);
    if (p.longer) longer.push(p.id);
  }
}
const labels = { own, pins: [...pins.values()], longer };

const changed = [...new Set([...Object.keys(was.own), ...Object.keys(labels.own)])]
  .filter(name => was.own[name] !== labels.own[name]).map(name => `${name}: ${was.own[name] ?? 0} → ${labels.own[name] ?? 0}`);
console.log(changed.join('\n') || 'no own label change', `\n${pins.size} pin labels, were ${was.pins.length}`,
  `\nlonger: ${places.filter(p => longer.includes(p.id)).map(p => p.name).join(', ')}`);
if (!process.argv.includes('--dry')) fs.writeFileSync(LABELS, JSON.stringify(labels));

// the nearest place whose label names the Gemeinde (Erlinsbach AG and SO are 400 m apart); one with nothing more
// ('Vechigen', not 'Vechigen Dorf') first
function getPinPlace([name, , lat, lon]) {
  const wanted = getNameKeys(name);
  const full = new RegExp(`^${RegExp.escape(stripQualifier(name))}[ -]`);
  const near = places.filter(p => getKm(lat, lon, p.lat, p.lon) <= RADIUS_KM)
    .map(p => ({ ...p, longer: !wanted.has(squash(stripQualifier(p.name))) }))
    .filter(p => !p.longer || full.test(p.name));
  return near.sort((a, b) => a.longer - b.longer || getKm(lat, lon, a.lat, a.lon) - getKm(lat, lon, b.lat, b.lon))[0];
}

// the first zoom with a village near the pin; without one, when OSM's labels name Gemeinden of its size (9 in 10 over
// 4000 inhabitants by z10)
function getOwnLabelZoom(lat, lon, pop) {
  const i = byZoom.findIndex(found => found.some(p => getKm(lat, lon, p.lat, p.lon) <= RADIUS_KM));
  return i < 0 ? (pop >= 4000 ? 10 : 11) : ZOOMS[i];
}

// city, town and village labels in the tiles around the towns' pins
async function getPlaces(z, towns) {
  const tiles = new Set();
  for (const [, , lat, lon] of towns) {
    const dLat = RADIUS_KM / 111, dLon = dLat / Math.cos(lat * Math.PI / 180);
    for (const x of new Set([getTileX(lon - dLon, z), getTileX(lon + dLon, z)]))
      for (const y of new Set([getTileY(lat + dLat, z), getTileY(lat - dLat, z)])) tiles.add(`${x}/${y}`);
  }
  const found = new Map();
  const queue = [...tiles];
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (queue.length) {
      const [x, y] = queue.pop().split('/').map(Number);
      const res = await fetch(tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y));
      if (!res.ok) throw new Error(`tile ${z}/${x}/${y}: ${res.status}`);
      const layer = new VectorTile(new PbfReader(new Uint8Array(await res.arrayBuffer()))).layers.place;
      for (let i = 0; i < (layer?.length ?? 0); i++) {
        const f = layer.feature(i), p = f.properties;
        if (!p.name || !['city', 'town', 'village'].includes(p.class)) continue;
        const [lon, lat] = f.toGeoJSON(x, y, z).geometry.coordinates;
        found.set(f.id, { id: f.id, name: p.name, lat, lon }); // tiles overlap at the edges
      }
    }
  }));
  return [...found.values()];
}

// 'Wildhaus-Alt St. Johann' -> wildhausaltstjohann, wildhaus, altstjohann, johann; words under 4 letters ('Les', 'Val')
// don't count
function getNameKeys(name) {
  const n = stripQualifier(name);
  return new Set([n, ...n.split(/\s*[-–/]\s*/), ...n.split(/[\s\-–/]+/).filter(w => w.length >= 4)].map(squash));
}

// 'Schlatt ZH', 'Montet (Broye)', 'Stadel b. Niederglatt'
function stripQualifier(s) {
  return s.replace(/ [A-Z]{2}$/, '').replace(/ \(.+\)$/, '').replace(/\bb\. /, 'bei ');
}

function squash(s) {
  return s.toLowerCase().replace(/\b(sankt|saint)\b/g, 'st').replace(/œ/g, 'oe').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
}

function getTileX(lon, z) {
  return Math.floor((lon + 180) / 360 * 2 ** z);
}

function getTileY(lat, z) {
  const r = lat * Math.PI / 180;
  return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z);
}

function getKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  return 6371 * Math.acos(Math.min(1, Math.sin(lat1 * r) * Math.sin(lat2 * r) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r)));
}
