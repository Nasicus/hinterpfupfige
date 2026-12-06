import { collection, doc, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { fitMinPop } from './data';
import { db } from './firebase';

export const TOUR_KEY = 'hp:tour';
export type TourSettings = { minPop: number; canton: string; timeLimit: number };

// the whole of Switzerland by default: that's the tour worth bragging about
export function getTourSettings(): TourSettings {
  const saved = JSON.parse(globalThis.localStorage?.getItem(TOUR_KEY) ?? '{}');
  const canton = saved.canton ?? '';
  return { canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(saved.minPop ?? 0, canton) };
}

// "Tour": every Gemeinde of a scope (size + canton) once, then it starts over. Kept in users/{uid}/tours/{scope}
// as { seen: town keys, cycles }, so it follows a Google account to every device.
export type Tour = { scope: string; seen: string[]; cycles: number };

// one Firestore doc id per size + canton, shared by tours and bests (best.ts)
export const getSettingScope = (minPop: number, canton: string) => `${minPop}_${canton || 'CH'}`;
export const toTownKey = (t: { name: string; c: number }) => `${t.name}|${t.c}`;

export function useTour(uid: string, scope: string) {
  const [tour, setTour] = useState<Tour | null>(null);
  useEffect(() => onSnapshot(doc(db, 'users', uid, 'tours', scope),
    s => setTour({ scope, seen: s.data()?.seen ?? [], cycles: s.data()?.cycles ?? 0 }),
    () => setTour({ scope, seen: [], cycles: 0 })), [uid, scope]);
  return tour?.scope === scope ? tour : null; // never the previous scope's progress
}

// true when this town completed the tour: seen starts over and the tour counts as done once more
export function markSeen(uid: string, scope: string, key: string, poolKeys: string[]) {
  const ref = doc(db, 'users', uid, 'tours', scope);
  return runTransaction(db, async tx => {
    const data = (await tx.get(ref)).data();
    const seen = new Set<string>(data?.seen ?? []).add(key);
    const done = poolKeys.every(k => seen.has(k));
    const cycles: number = data?.cycles ?? 0;
    tx.set(ref, { seen: done ? [] : [...seen], cycles: done ? cycles + 1 : cycles, updatedAt: serverTimestamp() });
    return done;
  });
}

// A guest moving into a Google account brings its tours: read as the guest, united into the account's as the account.
export async function mergeTours(guestUid: string, googleUid: string, googleDb: Firestore) {
  const mine = await getDocsFromServer(collection(db, 'users', guestUid, 'tours'));
  await Promise.all(mine.docs.map(d => runTransaction(googleDb, async tx => {
    const ref = doc(googleDb, 'users', googleUid, 'tours', d.id);
    const theirs = (await tx.get(ref)).data();
    const seen = new Set<string>([...(theirs?.seen ?? []), ...(d.data().seen ?? [])]);
    tx.set(ref, { seen: [...seen], cycles: Math.max(theirs?.cycles ?? 0, d.data().cycles ?? 0), updatedAt: serverTimestamp() });
  })));
}
