#!/usr/bin/env node
// Sets the `unlabeled` flag in src/data/towns.json from what the light map really shows: a Gemeinde gets its own label
// (lightstyle.ts) unless a place label where clicking gives full points reads its name or a part of it ('Jona' for
// Rapperswil-Jona). A longer name doesn't count: 'Oberbözberg' leaves Kirchbözberg as likely. OSM's tags can't tell, since
// OpenFreeMap fills name:de from Wikidata. build-data.py runs it; run it again when LOCAL_NAMES or OWN_NAMES change, or
// OpenFreeMap's labels.
// Usage: node tools/label-gemeinden.mjs [--dry]
import fs from 'node:fs';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const TOWNS = new URL('../src/data/towns.json', import.meta.url);
const STYLE = new URL('../src/lightstyle.ts', import.meta.url);
const Z = 13; // z12 drops hamlets in dense areas
const RADIUS_KM = 0.5; // geo.ts: full points

const data = JSON.parse(fs.readFileSync(TOWNS));
const style = fs.readFileSync(STYLE, 'utf8');
// the style's NAME expression: these show OSM's name, the rest name:de
const ownName = new Set(['LOCAL_NAMES', 'OWN_NAMES'].flatMap(k =>
  [...style.match(new RegExp(`const ${k} = \\[([^\\]]*)\\]`))[1].matchAll(/(['"])(.*?)\1/g)].map(m => m[2])));

const labels = await getLabels();
const changed = [];
for (const t of data.towns) {
  const [name, , lat, lon, , flag = 0, seat] = t;
  const wanted = getNameKeys(name);
  const unlabeled = labels.some(l => getKm(lat, lon, l.lat, l.lon) <= RADIUS_KM && wanted.has(squash(stripQualifier(l.text)))) ? 0 : 1;
  if (unlabeled !== flag) changed.push(`${unlabeled ? '+' : '-'} ${name}`);
  t.length = 5;
  if (seat) t.push(unlabeled, seat);
  else if (unlabeled) t.push(1);
}
console.log(changed.join('\n') || 'no change');
if (!process.argv.includes('--dry')) fs.writeFileSync(TOWNS, JSON.stringify(data));

async function getLabels() {
  const tpl = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
  const tiles = new Set();
  for (const [, , lat, lon] of data.towns) {
    const dLat = RADIUS_KM / 111, dLon = dLat / Math.cos(lat * Math.PI / 180);
    for (const x of new Set([getTileX(lon - dLon), getTileX(lon + dLon)]))
      for (const y of new Set([getTileY(lat + dLat), getTileY(lat - dLat)])) tiles.add(`${x}/${y}`);
  }
  const found = new Map();
  const queue = [...tiles];
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (queue.length) {
      const [x, y] = queue.pop().split('/').map(Number);
      const res = await fetch(tpl.replace('{z}', Z).replace('{x}', x).replace('{y}', y));
      if (!res.ok) throw new Error(`tile ${Z}/${x}/${y}: ${res.status}`);
      const layer = new VectorTile(new PbfReader(new Uint8Array(await res.arrayBuffer()))).layers.place;
      for (let i = 0; i < (layer?.length ?? 0); i++) {
        const f = layer.feature(i), p = f.properties;
        if (!p.name || !['city', 'town', 'village', 'hamlet', 'suburb'].includes(p.class)) continue;
        const [lon, lat] = f.toGeoJSON(x, y, Z).geometry.coordinates;
        const text = ownName.has(p.name) ? p.name : p['name:de'] ?? p.name;
        found.set(`${text}|${lat.toFixed(4)}|${lon.toFixed(4)}`, { text, lat, lon }); // tiles overlap at the edges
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
  return s.toLowerCase().replace(/\b(sankt|saint)\b/g, 'st').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
}

function getTileX(lon) {
  return Math.floor((lon + 180) / 360 * 2 ** Z);
}

function getTileY(lat) {
  const r = lat * Math.PI / 180;
  return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z);
}

function getKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  return 6371 * Math.acos(Math.min(1, Math.sin(lat1 * r) * Math.sin(lat2 * r) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r)));
}
