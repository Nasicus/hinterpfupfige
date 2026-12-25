import { T, type Town } from './data';

export type Pt = { lat: number; lon: number };
// a town as frozen into a duel: survives data rebuilds and yearly Gemeinde mergers
// also: a double name's other places, which count like the pin; only where there are any, and only since Dec 2026
export type Snap = { name: string; c: number; lat: number; lon: number; pop: number; nb: { name: string; lat: number; lon: number }[]; also?: Pt[] };
// at: when it was saved, client clock; duels only, and only since Dec 2026
// cantonRight: canton mode only, undefined without; pts includes its bonus
// cantonG: canton mode's first click, the one into the canton; only since Dec 2026
export type Guess = { g: Pt | null; d: number | null; pts: number; hint: number; ms: number; timedOut?: true; at?: number; cantonRight?: boolean; cantonG?: Pt };

const rad = Math.PI / 180;
export function getDistance(a: Pt, b: Pt) {
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export const MAX_POINTS = 1000; // per Gemeinde, before the canton bonus
// 1000 within 500 m, ~600 at 10 km, ~350 at 20 km, ~100 at 45 km
const getPoints = (d: number) => d <= 0.5 ? MAX_POINTS : Math.round(MAX_POINTS * Math.exp(-(d - 0.5) / 20));
export const HINT_MULT = [1, 0.7, 0.5, 0.35, 0.25]; // index = neighbours revealed
export const HINT_COST_PCT = 30; // what each of them takes off the points left, rounded
export const HINT_WORTH_KM = 7; // a hint pays off once it brings the pin this much closer: 20 * ln(1 / 0.7)
export const CANTON_BONUS = 250; // canton mode: the right canton, clicked before the town; hints don't touch it
// within one canton there's nothing to pick
export const hasCantonStep = (s: { cantonStep?: boolean; canton: string }) => !!s.cantonStep && !s.canton;
export const getTone = (p: number) => p >= 700 ? 'good' : p >= 300 ? 'mid' : 'bad';
export function getVerdict(r: Guess) {
  if (r.timedOut || r.d == null) return 'timeUp';
  if (r.d <= 2) return 'hammer';
  if (r.d <= 7) return 'veryGood';
  if (r.d <= 20) return 'notBad';
  if (r.d <= 50) return 'roughly';
  return 'lost';
}

const nf = new Intl.NumberFormat('de-CH');
export const formatNumber = (n: number) => nf.format(n);
export const formatKm = (d: number) => (d < 10 ? d.toFixed(1) : String(Math.round(d))) + ' km';
export const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// a time limit: 30 s, 1 min, 90 s, 2 min
export const formatLimit = (s: number) => s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} s`;
export const formatSecs = (ms: number) => ms < 60000 ? (ms / 1000).toFixed(1) + ' s' : formatClock(ms);

export function sample<X>(p: X[], n: number, random = Math.random): X[] {
  const items = [...p], out: X[] = [];
  while (out.length < n && items.length) out.push(items.splice(Math.floor(random() * items.length), 1)[0]);
  return out;
}

// Hints: close towns spread around the target. Proximity wins over size, a far city is a useless hint.
// Pop floors per hint, tried in order; nothing within NB_RADIUS falls back to anything (remote valleys).
const NB_FLOORS = [[2000, 1000, 0], [1000, 0], [1000, 0], [1000, 0]];
const NB_RADIUS = 20;   // km
const NB_KM_COST = 6;   // degrees of angular spread traded per km further away
const getBearing = (a: Pt, b: Pt) => Math.atan2((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) / rad;
const getAngleDiff = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

type N = { o: Town; d: number; b: number };
const getOthers = (t: Town): N[] => T.filter(o => o !== t).map(o => ({ o, d: getDistance(o, t), b: getBearing(t, o) }));

// Hard hints: the nearest town to the north, east, south and west, smallest first. A direction with none within
// HARD_RADIUS (the border) goes to the next nearest anywhere.
const HARD_RADIUS = 30; // km
function findHardNeighbors(t: Town): Town[] {
  const near = getOthers(t).sort((a, b) => a.d - b.d);
  const around = [0, 90, 180, 270].flatMap(dir => near.find(x => x.d <= HARD_RADIUS && getAngleDiff(x.b, dir) <= 45) ?? []);
  const picked = new Set([...around, ...near.filter(x => !around.includes(x)).slice(0, 4 - around.length)]);
  return [...picked].map(x => x.o).sort((a, b) => a.pop - b.pop);
}

function findNeighbors(t: Town): Town[] {
  const near = getOthers(t);
  const out: N[] = [];
  for (const floors of NB_FLOORS) {
    const free = near.filter(x => !out.includes(x));
    const cand = floors.map(f => free.filter(x => x.o.pop >= f && x.d <= NB_RADIUS)).find(c => c.length) ?? free;
    out.push(out.length ? pickSpread(cand, out) : pickFirst(cand));
  }
  return out.map(x => x.o);

  // nearest, but a much bigger town ≤2 km further wins (Riehen gets Basel, not Birsfelden)
  function pickFirst(cand: N[]) {
    const dMin = Math.min(...cand.map(x => x.d));
    const getFame = (x: N) => x.o.pop / (x.d + 1);
    return cand.filter(x => x.d <= dMin + 2).reduce((a, x) => getFame(x) > getFame(a) ? x : a);
  }
  function pickSpread(cand: N[], taken: N[]) {
    const getSpread = (x: N) => Math.min(...taken.map(y => getAngleDiff(x.b, y.b))) - NB_KM_COST * x.d;
    return cand.reduce((a, x) => getSpread(x) > getSpread(a) ? x : a);
  }
}

export const toSnap = (t: Town, hardHints: boolean): Snap => ({
  name: t.name, c: t.c, lat: t.lat, lon: t.lon, pop: t.pop,
  nb: (hardHints ? findHardNeighbors(t) : findNeighbors(t)).map(n => ({ name: n.name, lat: n.lat, lon: n.lon })),
  ...(t.also && { also: t.also }), // Firestore takes no undefined
});

export const getTownPlaces = (t: Snap): Pt[] => [t, ...t.also ?? []];
// the place a guess is measured to
export const getTarget = (t: Snap, g: Pt | null | undefined): Pt =>
  g ? getTownPlaces(t).reduce((a, p) => getDistance(g, p) < getDistance(g, a) ? p : a) : t;

type Tally = { pts: number; ms: number };
export const getTally = (gs: Guess[]): Tally => ({ pts: gs.reduce((a, g) => a + g.pts, 0), ms: gs.reduce((a, g) => a + g.ms, 0) });
// more points, then less time: > 0 means a is better, 0 exactly equal
export const compareTallies = (a: Tally, b: Tally) => a.pts !== b.pts ? a.pts - b.pts : b.ms - a.ms;

// the first click, unless the player just confirmed the spot in the right canton
export const getCantonPin = (r: Guess | undefined) =>
  r?.cantonG && !(r.cantonRight && r.g && getDistance(r.cantonG, r.g) < 1) ? r.cantonG : undefined;

const round5 = (x: number) => Math.round(x * 1e5) / 1e5;
const roundPt = (p: Pt): Pt => ({ lat: round5(p.lat), lon: round5(p.lon) });

export function scoreGuess(t: Snap, g: Pt | null, hint: number, ms: number, timedOut = false, cantonRight?: boolean, cantonG?: Pt | null): Guess {
  const bonus = cantonRight ? CANTON_BONUS : 0;
  const canton = { ...(cantonRight !== undefined && { cantonRight }), ...(cantonG && { cantonG: roundPt(cantonG) }) };
  if (!g) return { g: null, d: null, pts: bonus, hint, ms: Math.round(ms), ...(timedOut && { timedOut: true as const }), ...canton };
  const d = getDistance(g, getTarget(t, g));
  return {
    g: roundPt(g), d: Math.round(d * 100) / 100, pts: Math.round(getPoints(d) * HINT_MULT[hint]) + bonus,
    hint, ms: Math.round(ms), ...canton,
  };
}
