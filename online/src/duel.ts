import {
  collection, doc, getDocsFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where, type Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { CNAMES, CODES, getPool, type LevelId } from './data';
import type { Dict } from './i18n';
import { formatLimit, sample, toSnap, type Guess, type Snap } from './geo';
import { db } from './firebase';

// timeLimit: seconds per Gemeinde, 0 = none; missing in duels from before it existed
export type Settings = { rounds: number; perRound: number; level: LevelId; canton: string; timeLimit?: number };
export type Round = { by: string; towns: Snap[] };
export type Duel = {
  id: string;
  createdBy: string;
  players: string[]; // [creator, opponent]; opponent missing until someone joins via the link
  names: Record<string, string>;
  settings: Settings;
  rounds: Round[]; // generated one at a time, by whoever starts the round
  results: Record<string, Record<string, Guess[]>>; // uid -> "r<round>" -> one per town, saved after each guess
  turn: string; // '' = nobody can move (waiting for a join, or done)
  status: 'open' | 'active' | 'done';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

export const DEFAULT_SETTINGS: Settings = { rounds: 5, perRound: 3, level: 'towns', canton: '', timeLimit: 60 };

// ---------- turn logic (Quizduell order: A starts R1, B plays R1 + starts R2, A plays R2 + starts R3, …) ----------

export const getOpponent = (d: Duel, uid: string) => d.players.find(p => p !== uid);
const getStarter = (d: Duel, r: number) => d.players[r % 2];
export const getGuesses = (d: Duel, uid: string, r: number): Guess[] => d.results[uid]?.[`r${r}`] ?? [];
export const isRoundDone = (d: Duel, uid: string | undefined, r: number) =>
  !!uid && r < d.rounds.length && getGuesses(d, uid, r).length >= d.rounds[r].towns.length;

export type Action = { kind: 'play' | 'start'; r: number } | null;
export function getNextAction(d: Duel, uid: string): Action {
  if (!d.players.includes(uid)) return null;
  const o = getOpponent(d, uid);
  for (let r = 0; r < d.settings.rounds; r++) {
    if (r >= d.rounds.length) {
      if (getStarter(d, r) !== uid || (r > 0 && !isRoundDone(d, o, r - 1))) return null;
      return { kind: 'start', r };
    }
    if (isRoundDone(d, uid, r)) continue;
    // the starter plays first; you see their round only once they're through
    // the starter by position, not rounds[r].by: a seat handed to a Google account keeps its position, not that field
    return getStarter(d, r) === uid || isRoundDone(d, o, r) ? { kind: 'play', r } : null;
  }
  return null;
}

function getProgress(d: Duel): Pick<Duel, 'turn' | 'status'> {
  const isAllDone = (p: string) => Array.from({ length: d.settings.rounds }, (_, r) => r).every(r => isRoundDone(d, p, r));
  if (d.players.length === 2 && d.players.every(isAllDone)) return { turn: '', status: 'done' };
  return { turn: d.players.find(p => getNextAction(d, p)) ?? '', status: d.players.length < 2 ? 'open' : 'active' };
}

export const sumPts = (gs: Guess[]) => gs.reduce((a, g) => a + g.pts, 0);

export function getTotals(d: Duel, uid: string) {
  let pts = 0, ms = 0;
  for (let r = 0; r < d.settings.rounds; r++) for (const g of getGuesses(d, uid, r)) { pts += g.pts; ms += g.ms; }
  return { pts, ms };
}

// only rounds both have finished, so you never see their score for a round you haven't played
export function getScoreboard(d: Duel, uid: string) {
  const o = getOpponent(d, uid);
  let me = 0, them = 0;
  for (let r = 0; r < d.rounds.length; r++) {
    if (!o || !isRoundDone(d, uid, r) || !isRoundDone(d, o, r)) continue;
    me += sumPts(getGuesses(d, uid, r));
    them += sumPts(getGuesses(d, o, r));
  }
  return { me, them };
}

export function describe(s: Settings, t: Dict) {
  const region = s.canton ? CNAMES[CODES.indexOf(s.canton)] : t.allOfSwitzerlandLower;
  const time = s.timeLimit ? t.timePerTown(formatLimit(s.timeLimit)) : t.unlimitedTime;
  return `${t.describe(s.rounds, s.perRound, t.levels[s.level], region)} · ${time}`;
}

// points, then less time; '' = draw
export function getWinner(d: Duel) {
  const [a, b] = d.players;
  const ta = getTotals(d, a), tb = getTotals(d, b);
  if (ta.pts !== tb.pts) return ta.pts > tb.pts ? a : b;
  return ta.ms === tb.ms ? '' : ta.ms < tb.ms ? a : b;
}

// ---------- writes ----------

export async function createDuel(uid: string, name: string, settings: Settings, opponent?: { uid: string; name: string }) {
  const ref = doc(collection(db, 'duels'));
  const d = {
    createdBy: uid,
    players: opponent ? [uid, opponent.uid] : [uid],
    names: { [uid]: name, ...(opponent && { [opponent.uid]: opponent.name }) },
    settings,
    rounds: [],
    results: { [uid]: {}, ...(opponent && { [opponent.uid]: {} }) },
  };
  await setDoc(ref, { ...d, ...getProgress(d as unknown as Duel), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

async function mutate(id: string, fn: (d: Duel) => Partial<Duel> | null) {
  const ref = doc(db, 'duels', id);
  return runTransaction(db, async tx => {
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('Duel not found');
    const d = { ...s.data(), id } as Duel;
    const patch = fn(d);
    if (!patch) return d;
    const next = { ...d, ...patch };
    tx.update(ref, { ...patch, ...getProgress(next), updatedAt: serverTimestamp() });
    return next;
  });
}

export const joinDuel = (id: string, uid: string, name: string) => mutate(id, d => {
  if (d.players.includes(uid)) return null;
  if (d.players.length > 1) throw new Error('Someone else already took this duel');
  return { players: [...d.players, uid], names: { ...d.names, [uid]: name }, results: { ...d.results, [uid]: {} } };
});

export const startRound = (id: string, uid: string, r: number) => mutate(id, d => {
  const a = getNextAction(d, uid);
  if (a?.kind !== 'start' || a.r !== r) return null;
  const { level, canton, perRound } = d.settings;
  const p = getPool(level, canton);
  const used = new Set(d.rounds.flatMap(x => x.towns.map(t => t.name)));
  const fresh = p.filter(t => !used.has(t.name));
  const towns = sample(fresh.length >= perRound ? fresh : p, Math.min(perRound, p.length)).map(toSnap);
  return { rounds: [...d.rounds, { by: uid, towns }] };
});

// idx guards against double submits and a second tab replaying the same town
export const saveGuess = (id: string, uid: string, r: number, idx: number, g: Guess) => mutate(id, d => {
  const gs = getGuesses(d, uid, r);
  if (gs.length !== idx || getNextAction(d, uid)?.r !== r) return null;
  return { results: { ...d.results, [uid]: { ...d.results[uid], [`r${r}`]: [...gs, g] } } };
});

// A guest's seat in each of its duels moves to its Google account (account.ts). A duel between the two stays
// with the guest: it would turn into a duel against yourself.
export async function transferSeats(from: string, to: string) {
  const mine = await getDocsFromServer(query(collection(db, 'duels'), where('players', 'array-contains', from)));
  await Promise.all(mine.docs.map(s => moveSeat(s.id, from, to)));
}

function moveSeat(id: string, from: string, to: string) {
  const ref = doc(db, 'duels', id);
  return runTransaction(db, async tx => {
    const s = await tx.get(ref);
    const d = s.data() as Duel | undefined;
    if (!d || !d.players.includes(from) || d.players.includes(to)) return;
    const swap = (u: string) => u === from ? to : u;
    const rekey = <V,>(m: Record<string, V>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [swap(k), v]));
    tx.update(ref, {
      players: d.players.map(swap), names: rekey(d.names), results: rekey(d.results), createdBy: swap(d.createdBy),
      turn: swap(d.turn), updatedAt: serverTimestamp(),
    });
  });
}

// ---------- reads ----------

const fromSnap = (s: { id: string; data(): unknown }) => ({ ...(s.data() as object), id: s.id }) as Duel;

export function useDuel(id: string) {
  const [state, setState] = useState<{ duel: Duel | null; error: string | null; loading: boolean }>({ duel: null, error: null, loading: true });
  useEffect(() => onSnapshot(doc(db, 'duels', id),
    s => setState({ duel: s.exists() ? fromSnap(s) : null, error: null, loading: false }), // missing doc: duel null, no error
    e => setState({ duel: null, error: e.message, loading: false })), [id]);
  return state;
}

export function useMyDuels(uid: string | null) {
  const [duels, setDuels] = useState<Duel[] | null>(null);
  useEffect(() => {
    setDuels(null); // another account's list must not linger after a sign-in or sign-out
    return !uid ? undefined : onSnapshot(query(collection(db, 'duels'), where('players', 'array-contains', uid)),
    s => setDuels(s.docs.map(fromSnap).sort((a, b) => (b.updatedAt?.toMillis() ?? Date.now()) - (a.updatedAt?.toMillis() ?? Date.now()))),
    () => setDuels([]));
  }, [uid]);
  return duels;
}
