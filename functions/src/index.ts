import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging, type Message } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/firestore';
import * as logger from 'firebase-functions/logger';

initializeApp();
// next to the Firestore database; capped so a bug can't scale into a bill
setGlobalOptions({ region: 'europe-west6', maxInstances: 2 });

type Lang = 'en' | 'de' | 'gsw';
type Kind = 'turn' | 'joined' | 'done' | 'abandoned' | 'forfeited';
type DuelData = {
  players: string[]; names: Record<string, string>; turn: string; status: string; abandonedBy?: string; invite?: string;
  results?: Record<string, Record<string, unknown>>;
};

const TEXTS: Record<Lang, Record<Kind, (name: string) => string>> = {
  en: {
    turn: n => `${n} played, it's your turn!`,
    joined: n => `${n} accepted your duel.`,
    done: n => `${n} played the last round. Who won?`,
    abandoned: n => `${n} abandoned your duel.`,
    forfeited: n => `${n} abandoned your duel. You won!`,
  },
  de: {
    turn: n => `${n} hat gespielt, du bist dran!`,
    joined: n => `${n} hat dein Duell angenommen.`,
    done: n => `${n} hat die letzte Runde gespielt. Wer hat gewonnen?`,
    abandoned: n => `${n} hat euer Duell abgebrochen.`,
    forfeited: n => `${n} hat euer Duell abgebrochen. Du hast gewonnen!`,
  },
  gsw: {
    turn: n => `${n} hät gspilt, du bisch dra!`,
    joined: n => `${n} hät dis Duell aagnoh.`,
    done: n => `${n} hät di letscht Rundi gspilt. Wer hät gunne?`,
    abandoned: n => `${n} hät eues Duell abbroche.`,
    forfeited: n => `${n} hät eues Duell abbroche. Du häsch gunne!`,
  },
};

// tokens of uninstalled or reset browsers
const GONE = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

// At most one push per update, to the player who should look now. Same players in other seats is a guest
// moving into a Google account (src/duel.ts, moveSeat): nothing to tell.
function getPush(before: DuelData, after: DuelData): { to: string; kind: Kind } | null {
  if (before.players.some((p, k) => p !== after.players[k])) return null;
  if (after.abandonedBy && !before.abandonedBy) {
    const to = after.players.find(p => p !== after.abandonedBy);
    return to ? { to, kind: hasPlayed(after) ? 'forfeited' : 'abandoned' } : null;
  }
  if (after.status === 'done' && before.status !== 'done') {
    const to = after.players.find(p => p !== before.turn); // the one who didn't play last
    return before.turn && to ? { to, kind: 'done' } : null;
  }
  return after.turn && after.turn !== before.turn ? { to: after.turn, kind: 'turn' } : null;
}

// a loss for whoever abandons once anyone played (src/duel.ts, getOutcome); "r<round>" holds a player's guesses
const hasPlayed = (d: DuelData) =>
  Object.values(d.results ?? {}).some(r => Object.entries(r).some(([k, v]) => k.startsWith('r') && Array.isArray(v) && v.length > 0));

export const notifyDuel = onDocumentUpdated('duels/{id}', async event => {
  const before = event.data?.before.data() as DuelData | undefined;
  const after = event.data?.after.data() as DuelData | undefined;
  if (!before || !after) return;
  const push = getPush(before, after);
  if (!push || !after.players.includes(push.to)) return; // the rules keep turn to players; this guards the function too
  const from = String(after.names[after.players.find(p => p !== push.to) ?? ''] ?? '?').slice(0, 24);
  await sendPush(push.to, push.kind, from, event.params.id);
});

// someone accepted an invite link: their copy of the open duel is new (src/duel.ts, acceptInvite)
export const notifyInvite = onDocumentCreated('duels/{id}', async event => {
  const d = event.data?.data() as DuelData | undefined;
  if (!d?.invite || d.players.length !== 2) return;
  await sendPush(d.players[0], 'joined', String(d.names[d.players[1]] ?? '?').slice(0, 24), event.params.id);
});

async function sendPush(to: string, kind: Kind, from: string, duelId: string) {
  const devices = await getFirestore().collection('users').doc(to).collection('devices').limit(20).get();
  if (devices.empty) {
    logger.info('push, no devices', { to, kind, duelId });
    return;
  }
  // data only: the service worker (public/sw.js) shows it, the same way on every browser
  const messages: Message[] = devices.docs.map(d => {
    const lang: Lang = d.get('lang') in TEXTS ? d.get('lang') : 'en';
    return {
      token: d.id,
      data: { title: 'Hinterpfupfige', body: TEXTS[lang][kind](from), url: `/d/${duelId}`, tag: duelId },
      webpush: { headers: { Urgency: 'high', TTL: String(3 * 24 * 3600) } },
    };
  });
  if (process.env.FUNCTIONS_EMULATOR === 'true') {
    logger.info('push, not sent in the emulator', { to, messages: messages.map(m => m.data) });
    return;
  }
  const res = await getMessaging().sendEach(messages);
  // logged for every push: FCM accepting it is all we can see of web push
  const results = res.responses.map(r => r.success ? 'ok' : r.error?.code ?? 'error');
  const failed = results.some(c => c !== 'ok' && !GONE.includes(c));
  (failed ? logger.warn : logger.info)('push', { to, kind, duelId, results });
  await Promise.all(results.map((c, k) => GONE.includes(c) ? devices.docs[k].ref.delete() : null));
}

// The day's daily scores per mode, as plays per 10 points and whole seconds (src/daily.ts). A play counts once, when its
// 10th guess comes in; a guest's days moving into an account are created whole and were counted already.
export const countDaily = onDocumentUpdated('users/{uid}/dailies/{day}', async event => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after || before.guesses.length >= 10 || after.guesses.length !== 10) return;
  const sum = (key: 'pts' | 'ms') => after.guesses.reduce((a: number, g: Record<string, unknown>) => a + (Number(g[key]) || 0), 0);
  const bucket = Math.max(0, Math.min(999, Math.floor(sum('pts') / 10)));
  const secs = Math.max(0, Math.floor(sum('ms') / 1000));
  await getFirestore().doc(`dailies/${event.params.day}`).set({ [after.mode]: { [bucket]: { [secs]: FieldValue.increment(1) } } }, { merge: true });
});
