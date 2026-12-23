// The best practice round per setting (the same scope as tours), in users/{uid}/bests/{scope} = { best }.

import { collection, doc, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { fitMinPop } from './data';
import { db } from './firebase';
import { hasCantonStep } from './geo';
import { getSettingScope } from './tour';

export const PRACTICE_KEY = 'hp:practice';
export type PracticeSettings = { minPop: number; canton: string; timeLimit: number; cantonStep: boolean; hardHints: boolean };

export function getPracticeSettings(): PracticeSettings {
  const saved = JSON.parse(globalThis.localStorage?.getItem(PRACTICE_KEY) ?? '{}');
  const canton = saved.canton ?? '';
  return {
    canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(saved.minPop ?? 10000, canton),
    cantonStep: saved.cantonStep === true, hardHints: saved.hardHints === true,
  };
}

// canton mode scores up to 1250 a town: a best of its own
export const getBestScope = (s: PracticeSettings) => getSettingScope(s.minPop, s.canton) + (hasCantonStep(s) ? '_cantonStep' : '');

// 0 = no round played for this setting yet; null while loading
export function useBest(uid: string, scope: string) {
  const key = `${uid}:${scope}`;
  const [best, setBest] = useState<{ key: string; best: number } | null>(null);
  useEffect(() => onSnapshot(doc(db, 'users', uid, 'bests', scope),
    s => setBest({ key, best: s.data()?.best ?? 0 }), () => setBest({ key, best: 0 })), [uid, scope, key]);
  return best?.key === key ? best.best : null; // never the previous account's or setting's best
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

// a guest moving into an account keeps the higher best per setting (read as the guest, written as the account)
export async function mergeBests(guestUid: string, accountUid: string, accountDb: Firestore) {
  const mine = await getDocsFromServer(collection(db, 'users', guestUid, 'bests'));
  await Promise.all(mine.docs.map(d => runTransaction(accountDb, async tx => {
    const ref = doc(accountDb, 'users', accountUid, 'bests', d.id);
    const theirs: number = (await tx.get(ref)).data()?.best ?? 0;
    const ours: number = d.data().best ?? 0;
    if (ours > theirs) tx.set(ref, { best: ours, updatedAt: serverTimestamp() });
  })));
}
