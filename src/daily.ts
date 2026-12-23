// The daily: the same 10 Gemeinden for everyone, picked from the Swiss date. One play per account and day, in one
// mode, in users/{uid}/dailies/{day} = { mode, guesses }. The function countDaily counts finished plays into
// dailies/{day} = { [mode]: { [pts / 10]: { [whole seconds]: plays } } }, the day's distribution.

import { collection, doc, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { T } from './data';
import { db } from './firebase';
import { sample, toSnap, type Guess, type Snap } from './geo';

export type DailyMode = 'normal' | 'hard';
export type DailyPlay = { day: string; mode: DailyMode; guesses: Guess[] };
export type DailyCount = { bucket: number; secs: number; n: number };
export type DailyCounts = Record<DailyMode, DailyCount[]>;

export const DAILY_TOWNS = 10;
export const DAILY_TIME_LIMIT: Record<DailyMode, number> = { normal: 60, hard: 30 }; // seconds per Gemeinde
const BUCKET_PTS = 10; // these two also in functions/src/index.ts
export const BUCKETS = 1000; // 10'000 points goes with the 9'990s

const zurichDate = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });

// everyone's day turns at Swiss midnight, whatever the device's zone
export function getToday() {
  const p = Object.fromEntries(zurichDate.formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// a data rebuild changes the picks, so deploy one around midnight
export const getDailyTowns = (day: string): Snap[] => sample(T, DAILY_TOWNS, makeRandom(day)).map(town => toSnap(town, false));

// mulberry32, seeded with the day's FNV-1a hash
function makeRandom(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const getBucket = (pts: number) => Math.min(BUCKETS - 1, Math.floor(pts / BUCKET_PTS));
const getSecs = (ms: number) => Math.floor(ms / 1000);
export const isFinished = (p: DailyPlay) => p.guesses.length >= DAILY_TOWNS;

// The share of the mode's plays that did better, this one counted in: more points, or as many (to the 10) in less
// time (to the second). Null until this play is counted, a moment after its last guess, and while it's the only one.
export function getTopPercent(counts: DailyCount[], pts: number, ms: number) {
  const bucket = getBucket(pts), secs = getSecs(ms);
  const total = sumPlays(counts);
  if (total < 2 || !counts.some(c => c.bucket === bucket && c.secs === secs)) return null;
  const better = sumPlays(counts.filter(c => c.bucket > bucket || (c.bucket === bucket && c.secs < secs)));
  return Math.ceil((better + 1) * 100 / total); // multiplied first: 7 / 100 * 100 is 7.000000000000001
}

export const sumPlays = (counts: DailyCount[]) => counts.reduce((a, c) => a + c.n, 0);

// finished days only; the current streak still runs while today is open
export function getStreaks(plays: DailyPlay[], today: string) {
  const days = plays.filter(isFinished).map(p => toDayNumber(p.day)).sort((a, b) => a - b);
  let run = 0, longest = 0;
  days.forEach((d, k) => {
    run = k > 0 && d === days[k - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const last = days.at(-1);
  return { played: days.length, current: last !== undefined && toDayNumber(today) - last <= 1 ? run : 0, longest };
}

const toDayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86400000;

// all of an account's days; null while loading
export function useDailies(uid: string) {
  const [plays, setPlays] = useState<{ uid: string; list: DailyPlay[] } | null>(null);
  useEffect(() => onSnapshot(collection(db, 'users', uid, 'dailies'),
    s => setPlays({ uid, list: s.docs.map(d => ({ day: d.id, mode: d.get('mode'), guesses: d.get('guesses') ?? [] })) }),
    () => setPlays({ uid, list: [] })), [uid]);
  return plays?.uid === uid ? plays.list : null; // never the previous account's
}

// one day of an account; undefined while loading, null = not played
export function useDaily(uid: string, day: string) {
  const key = `${uid}:${day}`;
  const [play, setPlay] = useState<{ key: string; play: DailyPlay | null } | undefined>();
  useEffect(() => onSnapshot(doc(db, 'users', uid, 'dailies', day),
    s => setPlay({ key, play: s.exists() ? { day, mode: s.get('mode'), guesses: s.get('guesses') ?? [] } : null }),
    () => setPlay({ key, play: null })), [uid, day, key]);
  return play?.key === key ? play.play : undefined;
}

// null while loading
export function useDailyCounts(day: string) {
  const [counts, setCounts] = useState<{ day: string; counts: DailyCounts } | null>(null);
  useEffect(() => onSnapshot(doc(db, 'dailies', day),
    s => setCounts({ day, counts: { normal: toCounts(s.get('normal')), hard: toCounts(s.get('hard')) } }),
    () => {}), [day]);
  return counts?.day === day ? counts.counts : null;
}

const toCounts = (m: Record<string, Record<string, number>> | undefined): DailyCount[] =>
  Object.entries(m ?? {}).flatMap(([bucket, bySecs]) => Object.entries(bySecs).map(([secs, n]) => ({ bucket: Number(bucket), secs: Number(secs), n })));

// picking a mode starts the play: no second one that day, in neither mode (firestore.rules)
export const startDaily = (uid: string, day: string, mode: DailyMode) =>
  setDoc(doc(db, 'users', uid, 'dailies', day), { mode, guesses: [], updatedAt: serverTimestamp() });

// idx guards against double submits and a second tab replaying the same town
export function saveDailyGuess(uid: string, day: string, idx: number, g: Guess) {
  const ref = doc(db, 'users', uid, 'dailies', day);
  return runTransaction(db, async tx => {
    const guesses: Guess[] = (await tx.get(ref)).get('guesses') ?? [];
    if (guesses.length === idx) tx.update(ref, { guesses: [...guesses, g], updatedAt: serverTimestamp() });
  });
}

// A guest moving into an account brings its days, except those the account played itself. Read as the guest,
// written as the account; already counted, so countDaily skips them (it counts updates only).
export async function mergeDailies(guestUid: string, accountUid: string, accountDb: Firestore) {
  const mine = await getDocsFromServer(collection(db, 'users', guestUid, 'dailies'));
  await Promise.all(mine.docs.map(d => runTransaction(accountDb, async tx => {
    const ref = doc(accountDb, 'users', accountUid, 'dailies', d.id);
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref, { mode: d.get('mode'), guesses: d.get('guesses') ?? [], updatedAt: serverTimestamp() });
  })));
}
