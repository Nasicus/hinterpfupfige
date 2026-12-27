// The Gemeinden an account's latest try missed, or needed a hint for, in any mode: users/{uid}/misses/pile = { towns: town keys }.

import {
  arrayRemove, arrayUnion, collection, doc, getDoc, getDocsFromServer, onSnapshot, query, runTransaction, setDoc, where, type Firestore,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { getDailyTowns } from './daily';
import { T, type Town } from './data';
import { getGuesses, type Duel } from './duel';
import { auth, db } from './firebase';
import { CANTON_BONUS, type Guess } from './geo';
import { toTownKey } from './tour';

const KNOWN_PTS = 300; // about 25 km off

type Answer = { key: string; missed: boolean; at: number };

const isMissed = (g: Pick<Guess, 'pts' | 'hint' | 'cantonRight'>) => g.hint > 0 || g.pts - (g.cantonRight ? CANTON_BONUS : 0) < KNOWN_PTS;
const getPileRef = (d: Firestore, uid: string) => doc(d, 'users', uid, 'misses', 'pile');

export async function recordAnswer(town: { name: string; c: number }, g: Guess) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const key = toTownKey(town);
  await ensurePile(db, uid);
  await setDoc(getPileRef(db, uid), { towns: isMissed(g) ? arrayUnion(key) : arrayRemove(key) }, { merge: true });
}

// An account from before the pile starts with what it missed so far. Practice kept no guesses, so that's the other modes.
const ensured = new Map<string, Promise<void>>();
export function ensurePile(d: Firestore, uid: string) {
  const running = ensured.get(uid);
  if (running) return running;
  const created = createPile(d, uid);
  ensured.set(uid, created);
  created.catch(() => ensured.delete(uid));
  return created;
}

async function createPile(d: Firestore, uid: string) {
  const ref = getPileRef(d, uid);
  if ((await getDoc(ref)).exists()) return;
  const pile = new Set<string>();
  for (const a of (await getHistory(d, uid)).sort((a, b) => a.at - b.at)) {
    if (a.missed) pile.add(a.key);
    else pile.delete(a.key);
  }
  await runTransaction(d, async tx => {
    if (!(await tx.get(ref)).exists()) tx.set(ref, { towns: [...pile] });
  });
}

async function getHistory(d: Firestore, uid: string): Promise<Answer[]> {
  const [duels, dailies, tours] = await Promise.all([
    getDocsFromServer(query(collection(d, 'duels'), where('players', 'array-contains', uid))),
    getDocsFromServer(collection(d, 'users', uid, 'dailies')),
    getDocsFromServer(collection(d, 'users', uid, 'tours')),
  ]);
  const plays = await Promise.all(tours.docs.map(s => getDocsFromServer(collection(s.ref, 'plays'))));
  return [
    ...duels.docs.flatMap(s => getDuelAnswers(s.data() as Duel, uid)),
    ...dailies.docs.flatMap(s => {
      const towns = getDailyTowns(s.id); // wrong for past days once a data rebuild changes the picks: drop the dailies here then
      return (s.get('guesses') as Guess[]).map((g, j) => toAnswer(toTownKey(towns[j]), g, s.get('updatedAt').toMillis()));
    }),
    ...plays.flatMap(p => p.docs.map(s => toAnswer(s.get('town'), s.data() as Guess, s.get('at').toMillis()))),
  ];
}

const getDuelAnswers = (d: Duel, uid: string) => d.rounds.flatMap((round, r) =>
  getGuesses(d, uid, r).map((g, j) => toAnswer(toTownKey(round.towns[j]), g, g.at ?? d.updatedAt?.toMillis() ?? 0)));
const toAnswer = (key: string, g: Pick<Guess, 'pts' | 'hint' | 'cantonRight'>, at: number): Answer => ({ key, missed: isMissed(g), at });

export const getDuelTownKeys = (d: Duel, uid: string) => new Set(getDuelAnswers(d, uid).map(a => a.key));

// null while loading, and for an account without a pile yet
export function useMisses(uid: string | null) {
  const [pile, setPile] = useState<{ uid: string; towns: Town[] } | null>(null);
  useEffect(() => !uid ? undefined : onSnapshot(getPileRef(db, uid), s => {
    const keys = new Set<string>(s.get('towns'));
    setPile(s.exists() ? { uid, towns: T.filter(town => keys.has(toTownKey(town))) } : null); // drops Gemeinden merged away since
  }, () => setPile(null)), [uid]);
  return pile?.uid === uid ? pile.towns : null; // never the previous account's
}

// A guest moving into an account adds its pile to the account's. Before its duels, days and tours move: the account's
// own history mustn't bring back what the guest has learned since.
export async function mergeMisses(guestUid: string, accountUid: string, accountDb: Firestore) {
  await Promise.all([ensurePile(db, guestUid), ensurePile(accountDb, accountUid)]);
  const towns: string[] = (await getDoc(getPileRef(db, guestUid))).get('towns') ?? [];
  if (towns.length) await setDoc(getPileRef(accountDb, accountUid), { towns: arrayUnion(...towns) }, { merge: true });
}
