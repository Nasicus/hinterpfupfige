import raw from './data/cantons.json';
import type { Pt } from './geo';

// per canton (CODES order): polygons of rings of [lat, lon], from tools/build-cantons.py. Static, not lazy: a chunk
// that fails to load (an open tab after a deploy) would leave the canton step dead.
export const CANTON_SHAPES = raw as unknown as [number, number][][][][];

// canton index, -1 = outside Switzerland
export function findCanton(p: Pt) {
  return CANTON_SHAPES.findIndex(polys => {
    let inside = false; // even-odd over every ring: holes and enclaves come out right
    for (const ring of polys.flat()) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [yi, xi] = ring[i], [yj, xj] = ring[j];
        if ((yi > p.lat) !== (yj > p.lat) && p.lon < (xj - xi) * (p.lat - yi) / (yj - yi) + xi) inside = !inside;
      }
    }
    return inside;
  });
}
