import {
  collection, doc, getDocsFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where, type Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { BASEMAPS, CNAMES, CODES, getPool } from './data';
import type { Dict } from './i18n';
import {
  CANTON_BONUS, compareTallies, formatLimit, formatNumber, getTally, hasCantonStep, MAX_POINTS, sample, toSnap, type Guess, type Snap,
} from './geo';
import { db } from './firebase';

// timeLimit: seconds per Gemeinde, 0 = none
// minPop: inhabitants a Gemeinde needs at least, 0 = all
// map: the basemap both play on, '' = each their own; missing in older duels
// cantonStep: canton mode (geo.ts, hasCantonStep); missing in older duels
// noHints: no nearby Gemeinden to reveal, for both; missing in older duels
// hardHints: little-known ones to reveal (geo.ts, findHardNeighbors); missing in older duels
export type Settings = { rounds: number; perRound: number; minPop: number; canton: string; timeLimit: number; map?: string; cantonStep?: boolean; noHints?: boolean; hardHints?: boolean };
type Round = { by: string; towns: Snap[] };
// "r<round>": one guess per town, saved after each; "n<round>": a line to the opponent, shown once they've played the round too
type Results = { [k: `r${number}`]: Guess[]; [k: `n${number}`]: string };
export type Duel = {
  id: string;
  createdBy: string;
  players: string[]; // [inviter, opponent]; just the inviter in an open duel, the template its link copies
  names: Record<string, string>;
  settings: Settings;
  rounds: Round[]; // generated one at a time, by whoever starts the round
  results: Record<string, Results>;
  turn: string; // '' = nobody can move (an open duel after its round 1, or done)
  status: 'open' | 'active' | 'done';
  abandonedBy?: string; // the player who ended it early: done, a loss for them once anyone played (getOutcome)
  invite?: string; // the open duel it was copied from: everyone who accepts an invite link gets their own duel
  invitee?: string; // whom an open duel is meant for, a note for the inviter to tell invites apart
  rematchOf?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

export const DEFAULT_SETTINGS: Settings = { rounds: 5, perRound: 3, minPop: 10000, canton: '', timeLimit: 60, map: '', cantonStep: false, noHints: false, hardHints: false };


// ---------- turn logic (Quizduell order: A starts R1, B plays R1 + starts R2, A plays R2 + starts R3, …) ----------

export const getOpponent = (d: Duel, uid: string) => d.players.find(p => p !== uid);
export const getStarter = (d: Duel, r: number) => d.players[r % 2];
export const getGuesses = (d: Duel, uid: string, r: number): Guess[] => d.results[uid]?.[`r${r}`] ?? [];
export const getNote = (d: Duel, uid: string, r: number) => d.results[uid]?.[`n${r}`] ?? '';
export const NOTE_MAX = 100;
export const isRoundDone = (d: Duel, uid: string | undefined, r: number) =>
  !!uid && r < d.rounds.length && getGuesses(d, uid, r).length >= d.rounds[r].towns.length;

type Action = { kind: 'play' | 'start'; r: number } | null;
export function getNextAction(d: Duel, uid: string): Action {
  if (d.abandonedBy || !d.players.includes(uid)) return null;
  const o = getOpponent(d, uid);
  for (let r = 0; r < d.settings.rounds; r++) {
    if (r >= d.rounds.length) {
      if (getStarter(d, r) !== uid || (r > 0 && !isRoundDone(d, o, r - 1))) return null;
      return { kind: 'start', r };
    }
    if (isRoundDone(d, uid, r)) continue;
    // the starter plays first; you see their round only once they're through
    // the starter by position, not rounds[r].by: a seat handed to an account keeps its position, not that field
    return getStarter(d, r) === uid || isRoundDone(d, o, r) ? { kind: 'play', r } : null;
  }
  return null;
}

function getProgress(d: Duel): Pick<Duel, 'turn' | 'status'> {
  if (d.abandonedBy) return { turn: '', status: 'done' };
  const isAllDone = (p: string) => Array.from({ length: d.settings.rounds }, (_, r) => r).every(r => isRoundDone(d, p, r));
  if (d.players.length === 2 && d.players.every(isAllDone)) return { turn: '', status: 'done' };
  return { turn: d.players.find(p => getNextAction(d, p)) ?? '', status: d.players.length < 2 ? 'open' : 'active' };
}

export const getTotals = (d: Duel, uid: string) =>
  getTally(Array.from({ length: d.settings.rounds }, (_, r) => getGuesses(d, uid, r)).flat());

// Each round is worth one win, however big the margin, so a bad round can be made up. Equal points: the faster one's.
// '' = not both done, or exactly the same time too.
export function getRoundWinner(d: Duel, r: number) {
  const [a, b] = d.players;
  if (!b || !isRoundDone(d, a, r) || !isRoundDone(d, b, r)) return '';
  const c = compareTallies(getTally(getGuesses(d, a, r)), getTally(getGuesses(d, b, r)));
  return c > 0 ? a : c < 0 ? b : '';
}

// rounds won and points, over the rounds both have finished: you never see their score for a round you haven't played
export function getScoreboard(d: Duel, uid: string) {
  const o = getOpponent(d, uid);
  const sb = { me: 0, them: 0, mePts: 0, themPts: 0 };
  for (let r = 0; r < d.rounds.length; r++) {
    if (!o || !isRoundDone(d, uid, r) || !isRoundDone(d, o, r)) continue;
    sb.mePts += getTally(getGuesses(d, uid, r)).pts;
    sb.themPts += getTally(getGuesses(d, o, r)).pts;
    const w = getRoundWinner(d, r);
    if (w === uid) sb.me++;
    else if (w === o) sb.them++;
  }
  return sb;
}

export const getInviteLabel = (d: Duel, t: Dict) => d.invitee ? t.inviteFor(d.invitee) : t.yourInvite;

export function describe(s: Settings, t: Dict) {
  const region = s.canton ? CNAMES[CODES.indexOf(s.canton)] : t.allOfSwitzerlandLower;
  const time = s.timeLimit ? t.timePerTown(formatLimit(s.timeLimit)) : t.unlimitedTime;
  const size = s.minPop ? t.fromPop(formatNumber(s.minPop)) : t.allSizes;
  const map = s.map && t.mapOnly(BASEMAPS.find(b => b.id === s.map)?.label ?? s.map);
  return [t.describe(s.rounds, s.perRound, size, region), time, hasCantonStep(s) && t.cantonFirstLower, s.noHints && t.noHintsLower, s.hardHints && t.hardHintsLower, map].filter(Boolean).join(' · ');
}

// the one setting most worth bragging about, '' = a plain duel
function getHook(s: Settings, t: Dict) {
  if (s.map === 'noname') return t.hookNoName;
  if (hasCantonStep(s)) return t.hookCantonFirst;
  if (getPool(s.minPop, s.canton).some(x => x.pop < 1000)) return t.hookTiny(formatNumber(1000));
  if (s.timeLimit && s.timeLimit <= 30) return t.hookFast(formatLimit(s.timeLimit));
  if (s.canton) return t.hookCanton(CNAMES[CODES.indexOf(s.canton)]);
  return '';
}

// an open duel's invite: the inviter's round 1 is the score to beat, the opponent plays the same Gemeinden
export function getChallengeText(d: Duel, name: string, t: Dict) {
  const hook = getHook(d.settings, t);
  if (!isRoundDone(d, d.createdBy, 0)) return t.shareChallenge(name, hook);
  const pts = getTally(getGuesses(d, d.createdBy, 0)).pts;
  const max = d.rounds[0].towns.length * (MAX_POINTS + (hasCantonStep(d.settings) ? CANTON_BONUS : 0));
  return t.shareScore(name, formatNumber(pts), formatNumber(max), hook);
}

// more rounds won; level on rounds: total points, then less time; winner '' = draw. Abandoned: the other player won once
// anyone played, else nobody; nobody either when the seat that abandoned moved to an account since (moveSeat keeps
// abandonedBy)
export function getOutcome(d: Duel): { winner: string; by: 'rounds' | 'pts' | 'time' | 'draw' | 'abandoned' } {
  if (d.abandonedBy) {
    const won = hasPlayed(d) && d.players.includes(d.abandonedBy);
    return { winner: won ? d.players.find(p => p !== d.abandonedBy) ?? '' : '', by: 'abandoned' };
  }
  const [a, b] = d.players;
  const sb = getScoreboard(d, a);
  if (sb.me !== sb.them) return { winner: sb.me > sb.them ? a : b, by: 'rounds' };
  const ta = getTotals(d, a), tb = getTotals(d, b);
  const c = compareTallies(ta, tb);
  if (!c) return { winner: '', by: 'draw' };
  return { winner: c > 0 ? a : b, by: ta.pts !== tb.pts ? 'pts' : 'time' };
}

export const hasPlayed = (d: Duel) => d.players.some(p => d.rounds.some((_, r) => getGuesses(d, p, r).length > 0));

// ---------- writes ----------

export const SHAPE_KEY = 'hp:duelShape'; // Home's placeholder: rows per list last time on this device, and whose

// a first duel: Home's placeholder would say there are none until the list loads
function forgetNoDuels() {
  const saved = JSON.parse(localStorage.getItem(SHAPE_KEY) ?? 'null') as { rows: number[] } | null;
  if (saved && !saved.rows.some(n => n > 0)) localStorage.removeItem(SHAPE_KEY);
}

// opponent: a rematch, seated right away, rematchOf lets firestore.rules check that the two already played; else an open duel
function buildDuel(uid: string, name: string, settings: Settings,
  { opponent, invitee }: { opponent?: { uid: string; name: string; rematchOf: string }; invitee?: string }) {
  const d = {
    createdBy: uid,
    ...(opponent && { rematchOf: opponent.rematchOf }),
    ...(!opponent && invitee && { invitee }),
    players: opponent ? [uid, opponent.uid] : [uid],
    names: { [uid]: name, ...(opponent && { [opponent.uid]: opponent.name }) },
    settings,
    rounds: [],
    results: { [uid]: {}, ...(opponent && { [opponent.uid]: {} }) },
  };
  return { ...d, ...getProgress(d as unknown as Duel), createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
}

export async function createDuel(uid: string, name: string, settings: Settings, invitee?: string) {
  forgetNoDuels();
  const ref = doc(collection(db, 'duels'));
  await setDoc(ref, buildDuel(uid, name, settings, { invitee }));
  return ref.id;
}

// One rematch per duel, at an id derived from it: whoever asks second lands in the first one's, with its settings
export async function createRematch(old: Duel, uid: string, name: string, settings: Settings) {
  const ref = doc(db, 'duels', await getRematchId(old.id));
  const o = getOpponent(old, uid)!;
  return runTransaction(db, async tx => {
    if ((await tx.get(ref)).exists()) return ref.id;
    tx.set(ref, buildDuel(uid, name, settings, { opponent: { uid: o, name: old.names[o], rematchOf: old.id } }));
    return ref.id;
  });
}

// hex: no '_', which firestore.rules keeps for invite copies
async function getRematchId(id: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`rematch:${id}`));
  return Array.from(new Uint8Array(hash).slice(0, 10), b => b.toString(16).padStart(2, '0')).join('');
}

async function mutate(id: string, fn: (d: Duel) => Partial<Duel> | null) {
  const ref = doc(db, 'duels', id);
  return runTransaction(db, async tx => {
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('Duel not found');
    const d = { ...s.data(), id } as Duel;
    const patch = fn(d);
    if (!patch) return d;
    const progress = getProgress({ ...d, ...patch });
    tx.update(ref, { ...patch, ...progress, updatedAt: serverTimestamp() });
    return { ...d, ...patch, ...progress };
  });
}

export const abandonDuel = (id: string, uid: string) =>
  mutate(id, d => d.status === 'active' && d.players.includes(uid) ? { abandonedBy: uid } : null);

// one per person and invite: opening the link again leads back to it
export const getCopyId = (invite: string, uid: string) => `${invite}_${uid}`;

// Accepting an open duel copies it: same settings, the inviter's round 1 if played, the one accepting in the second
// seat. The open duel stays, for the next one with the link.
export function acceptInvite(id: string, uid: string, name: string) {
  forgetNoDuels();
  const ref = doc(db, 'duels', getCopyId(id, uid));
  return runTransaction(db, async tx => {
    const [ts, cs] = await Promise.all([tx.get(doc(db, 'duels', id)), tx.get(ref)]);
    if (cs.exists()) return fromSnap(cs);
    if (!ts.exists()) throw new Error('Invite not found');
    const t = fromSnap(ts), c = t.players[0];
    const d = {
      createdBy: c, invite: id, players: [c, uid], names: { [c]: t.names[c], [uid]: name },
      settings: t.settings, rounds: t.rounds, results: { [c]: t.results[c], [uid]: {} },
    };
    const next = { ...d, ...getProgress(d as Duel) };
    tx.set(ref, { ...next, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { ...next, id: ref.id } as Duel;
  });
}

// the duel as of the last round started here: a transaction isn't applied locally, so the next page's first snapshot,
// from the cache, can still lack the round
let lastStarted: Duel | null = null;

export async function startRound(id: string, uid: string, r: number) {
  const duel = await mutate(id, d => {
    const a = getNextAction(d, uid);
    if (a?.kind !== 'start' || a.r !== r) return null;
    const { perRound } = d.settings;
    const p = getPool(d.settings.minPop, d.settings.canton);
    const used = new Set(d.rounds.flatMap(x => x.towns.map(t => t.name)));
    const fresh = p.filter(t => !used.has(t.name));
    const towns = sample(fresh.length >= perRound ? fresh : p, Math.min(perRound, p.length)).map(town => toSnap(town, !!d.settings.hardHints));
    return { rounds: [...d.rounds, { by: uid, towns }] };
  });
  lastStarted = duel;
  return duel;
}

// idx guards against double submits and a second tab replaying the same town
export const saveGuess = (id: string, uid: string, r: number, idx: number, g: Guess) => mutate(id, d => {
  const gs = getGuesses(d, uid, r);
  if (gs.length !== idx || getNextAction(d, uid)?.r !== r) return null;
  return { results: { ...d.results, [uid]: { ...d.results[uid], [`r${r}`]: [...gs, { ...g, at: Date.now() }] } } };
});

// one per round, once you've played it; inside results, so invite copies and moved seats take it along
export const saveNote = (id: string, uid: string, r: number, text: string) => mutate(id, d => {
  const note = text.trim().slice(0, NOTE_MAX);
  if (!note || d.abandonedBy || !isRoundDone(d, uid, r) || getNote(d, uid, r)) return null;
  return { results: { ...d.results, [uid]: { ...d.results[uid], [`n${r}`]: note } } };
});

// A guest's seat in each of its duels moves to its account (account.ts). A duel between the two stays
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

// per account too: moving a guest's seat to an account cuts the guest's listener off (firestore.rules, get)
export function useDuel(id: string, uid: string) {
  const [state, setState] = useState<{ duel: Duel | null; error: string | null; loading: boolean }>({ duel: null, error: null, loading: true });
  const [listenerNo, setListenerNo] = useState(0);
  useEffect(() => onSnapshot(doc(db, 'duels', id),
    s => {
      if (listenerNo > 0 && s.metadata.fromCache) return; // the cache can still hold the duel from before refresh
      const duel = s.exists() ? fromSnap(s) : null; // missing doc: duel null, no error
      const isStale = s.metadata.fromCache && lastStarted?.id === id && !!duel && duel.rounds.length < lastStarted.rounds.length;
      setState({ duel: isStale ? lastStarted : duel, error: null, loading: false });
    },
    e => setState({ duel: null, error: e.code === 'permission-denied' ? 'unavailable' : e.message, loading: false })), [id, uid, listenerNo]);
  return { ...state, refresh };

  // shows what a write returned and listens anew: a listener can go silent (phone locked, network switched) while writes still work
  function refresh(duel: Duel) {
    setState({ duel, error: null, loading: false });
    setListenerNo(n => n + 1);
  }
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
