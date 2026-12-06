import { collection, doc, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { CNAMES, CODES, fitMinPop, getPool } from './data';
import { db } from './firebase';
import type { Dict } from './i18n';

// the picker for a new tour remembers its last choice
export const TOUR_KEY = 'hp:tour';
export type TourSettings = { minPop: number; canton: string; timeLimit: number };

// the whole of Switzerland by default: that's the tour worth bragging about
export function getTourSettings(): TourSettings {
  const saved = JSON.parse(globalThis.localStorage?.getItem(TOUR_KEY) ?? '{}');
  const canton = saved.canton ?? '';
  return { canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(saved.minPop ?? 0, canton) };
}

// "Tour de Suisse": every Gemeinde of a scope (size + canton) once, then it starts over. Kept in users/{uid}/tours/{scope}
// as { seen: town keys, cycles, timeLimit }, so it follows a Google account to every device. No timeLimit = none
// (tours from before it was stored).
export type Tour = { scope: string; seen: string[]; cycles: number; timeLimit: number; updatedAt: number };

// one Firestore doc id per size + canton, shared by tours and bests (best.ts)
export const getSettingScope = (minPop: number, canton: string) => `${minPop}_${canton || 'CH'}`;
export const toTownKey = (t: { name: string; c: number }) => `${t.name}|${t.c}`;

export function parseScope(scope: string) {
  const [minPop, canton] = scope.split('_');
  return { minPop: Number(minPop), canton: canton === 'CH' ? '' : canton };
}

export function getTourName(scope: string, t: Dict) {
  const { canton } = parseScope(scope);
  return canton ? t.cantonName(CNAMES[CODES.indexOf(canton)]) : t.allOfSwitzerland;
}

export function getScopePool(scope: string) {
  const { minPop, canton } = parseScope(scope);
  return getPool(minPop, canton);
}

// keys of Gemeinden gone after a data rebuild don't count
export function getProgress(scope: string, seenKeys: string[]) {
  const seen = new Set(seenKeys);
  const pool = getScopePool(scope);
  return { seen: pool.filter(town => seen.has(toTownKey(town))).length, total: pool.length };
}

// most recently played first; null while loading
export function useTours(uid: string) {
  const [tours, setTours] = useState<{ uid: string; list: Tour[] } | null>(null);
  useEffect(() => onSnapshot(collection(db, 'users', uid, 'tours'), s => {
    const list = s.docs.map(d => {
      const data = d.data({ serverTimestamps: 'estimate' });
      return { scope: d.id, seen: data.seen ?? [], cycles: data.cycles ?? 0, timeLimit: data.timeLimit ?? 0, updatedAt: data.updatedAt?.toMillis() ?? 0 };
    });
    setTours({ uid, list: list.sort((a, b) => b.updatedAt - a.updatedAt) });
  }, () => setTours({ uid, list: [] })), [uid]);
  return tours?.uid === uid ? tours.list : null; // never the previous account's tours
}

// true when this town completed the tour: seen starts over and the tour counts as done once more
export function markSeen(uid: string, scope: string, key: string, poolKeys: string[], timeLimit: number) {
  const ref = doc(db, 'users', uid, 'tours', scope);
  return runTransaction(db, async tx => {
    const data = (await tx.get(ref)).data();
    const seen = new Set<string>(data?.seen ?? []).add(key);
    const done = poolKeys.every(k => seen.has(k));
    const cycles: number = data?.cycles ?? 0;
    tx.set(ref, { seen: done ? [] : [...seen], cycles: done ? cycles + 1 : cycles, timeLimit, updatedAt: serverTimestamp() });
    return done;
  });
}

// A guest moving into a Google account brings its tours: read as the guest, united into the account's as the account,
// whose time limit wins.
export async function mergeTours(guestUid: string, googleUid: string, googleDb: Firestore) {
  const mine = await getDocsFromServer(collection(db, 'users', guestUid, 'tours'));
  await Promise.all(mine.docs.map(d => runTransaction(googleDb, async tx => {
    const ref = doc(googleDb, 'users', googleUid, 'tours', d.id);
    const theirs = (await tx.get(ref)).data();
    const seen = new Set<string>([...(theirs?.seen ?? []), ...(d.data().seen ?? [])]);
    const timeLimit = theirs ? theirs.timeLimit : d.data().timeLimit;
    tx.set(ref, {
      seen: [...seen], cycles: Math.max(theirs?.cycles ?? 0, d.data().cycles ?? 0), updatedAt: serverTimestamp(),
      ...(timeLimit != null && { timeLimit }),
    });
  })));
}
