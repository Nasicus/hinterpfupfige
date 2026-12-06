import { collection, doc, getDocsFromServer, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { db } from './firebase';

// The best practice round per setting (the same scope as tours), in users/{uid}/bests/{scope} = { best }.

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
