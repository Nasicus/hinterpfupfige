// The town data is maintained in ../index.html (by tools/build-data.py); this copies it out as JSON.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const grab = name => {
  const m = html.match(new RegExp(`const ${name} = (\\[.*?\\]);\\n`));
  if (!m) throw new Error(`${name} not found in index.html`);
  return JSON.parse(m[1].replaceAll("'", '"'));
};
const data = { towns: grab('TOWNS_RAW'), classics: grab('GEOGUESSR_RAW'), codes: grab('CODES'), cnames: grab('CNAMES') };
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/towns.json', import.meta.url), JSON.stringify(data));
console.log(`towns.json: ${data.towns.length} towns`);
