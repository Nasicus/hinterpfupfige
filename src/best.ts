// The best practice round per setting (the same scope as tours), in users/{uid}/bests/{scope} = { best }.

import { collection, doc, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { fitMinPop, toMinPop } from './data';
import { db } from './firebase';

export const PRACTICE_KEY = 'hp:practice';
export type PracticeSettings = { minPop: number; canton: string; timeLimit: number };

export function getPracticeSettings(): PracticeSettings {
  const saved = JSON.parse(globalThis.localStorage?.getItem(PRACTICE_KEY) ?? '{}');
  const canton = saved.canton ?? '';
  return { canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(toMinPop(saved), canton) };
}

// 0 = no round played for this setting yet; null while loading
export function useBest(uid: string, scope: string) {
  const [best, setBest] = useState<{ scope: string; best: number } | null>(null);
  useEffect(() => onSnapshot(doc(db, 'users', uid, 'bests', scope),
    s => setBest({ scope, best: s.data()?.best ?? 0 }), () => setBest({ scope, best: 0 })), [uid, scope]);
  return best?.scope === scope ? best.best : null;
}

// keeps the higher score; returns the best before this round (0 = first round for this setting)
export function saveBest(uid: string, scope: string, total: number) {
  const ref = doc(db, 'users', uid, 'bests', scope);
  return runTransaction(db, async tx => {
    const prev: number = (await tx.get(ref)).data()?.best ?? 0;
    if (total > prev) tx.set(ref, { best: total, updatedAt: serverTimestamp() });
    return prev;
  });
}

// a guest moving into a Google account keeps the higher best per setting (read as the guest, written as the account)
export async function mergeBests(guestUid: string, googleUid: string, googleDb: Firestore) {
  const mine = await getDocsFromServer(collection(db, 'users', guestUid, 'bests'));
  await Promise.all(mine.docs.map(d => runTransaction(googleDb, async tx => {
    const ref = doc(googleDb, 'users', googleUid, 'bests', d.id);
    const theirs: number = (await tx.get(ref)).data()?.best ?? 0;
    const ours: number = d.data().best ?? 0;
    if (ours > theirs) tx.set(ref, { best: ours, updatedAt: serverTimestamp() });
  })));
}
