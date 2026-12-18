#!/usr/bin/env node
// Sets the own-label zoom in src/data/towns.json from what the light map really shows: a Gemeinde gets its own label
// (lightstyle.ts) unless a city, town or village label where clicking gives full points reads its name, its name and more
// ('Küssnacht am Rigi') or a part of it ('Jona' for Rapperswil-Jona). Other longer names don't count: 'Oberbözberg'
// leaves Kirchbözberg as likely. Hamlets don't either, they only show from Leaflet 14.
// The own label shows from the tile zoom that first has a village near the pin, so it comes with the villages around it
// instead of naming small Gemeinden further out than the rest.
// build-data.py runs it; run it again when OpenFreeMap's labels change.
// Usage: node tools/label-gemeinden.mjs [--dry]
import fs from 'node:fs';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const TOWNS = new URL('../src/data/towns.json', import.meta.url);
const Z = 13;
const RADIUS_KM = 0.5; // geo.ts: full points

const data = JSON.parse(fs.readFileSync(TOWNS));
const tpl = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];

const places = await getPlaces(Z, data.towns);
const own = data.towns.filter(([name, , lat, lon]) => {
  const wanted = getNameKeys(name);
  const full = new RegExp(`^${RegExp.escape(stripQualifier(name))}[ -]`);
  return !places.some(p => getKm(lat, lon, p.lat, p.lon) <= RADIUS_KM &&
    (wanted.has(squash(stripQualifier(p.name))) || full.test(p.name)));
});
const zooms = [9, 10, 11, 12]; // MapLibre zoom = tile zoom
const lower = await Promise.all(zooms.map(z => getPlaces(z, own)));

const changed = [];
for (const t of data.towns) {
  const [name, , lat, lon, pop, was = 0, seat] = t;
  const zoom = own.includes(t) ? getOwnLabelZoom(lat, lon, pop) : 0;
  if (zoom !== was) changed.push(`${name}: ${was} → ${zoom}`);
  t.length = 5;
  if (seat) t.push(zoom, seat);
  else if (zoom) t.push(zoom);
}
console.log(changed.join('\n') || 'no change');
if (!process.argv.includes('--dry')) fs.writeFileSync(TOWNS, JSON.stringify(data));

// the first zoom with a village near the pin; without one, when OSM's labels name Gemeinden of its size (9 in 10 over
// 4000 inhabitants by z10)
function getOwnLabelZoom(lat, lon, pop) {
  const i = [...lower, places].findIndex(found => found.some(p => getKm(lat, lon, p.lat, p.lon) <= RADIUS_KM));
  return i < 0 ? (pop >= 4000 ? 10 : 11) : [...zooms, Z][i];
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
        found.set(`${p.name}|${lat.toFixed(4)}|${lon.toFixed(4)}`, { name: p.name, lat, lon }); // tiles overlap at the edges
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
