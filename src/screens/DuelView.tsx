import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { Fragment, useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Landing } from '../components/Landing';
import { NameGate, Page } from '../components/Page';
import { PushButton } from '../components/PushButton';
import { RoundNotes } from '../components/RoundNotes';
import { ShareButton } from '../components/ShareButton';
import { getCodeToAdd } from '../data';
import {
  abandonDuel, acceptInvite, describe, getInviteLabel, startRound, getCopyId, getGuesses, getOutcome, getRoundWinner, getNextAction, getOpponent, hasPlayed, isRoundDone, getScoreboard, getTotals, useDuel, useMyDuels, type Duel,
} from '../duel';
import { db, getName } from '../firebase';
import { formatClock, formatSecs, formatNumber, formatKm, getTally, getTone } from '../geo';
import { useAgo, useT, type Dict } from '../i18n';
import { getDuelTownKeys, useMisses } from '../misses';
import { getPreviousPath, go, Link, useTitle } from '../router';
import { toTownKey } from '../tour';

export function DuelView({ id, uid }: { id: string; uid: string }) {
  const t = useT();
  const { duel: d, error, loading } = useDuel(id, uid);
  const mine = useMyDuels(uid);
  const pile = useMisses(uid);
  useTitle(!d ? 'Hinterpfupfige'
    : d.players.includes(uid) ? `${d.players.map(p => d.names[p]).join(' vs ')} · Hinterpfupfige`
    : `${t.challengesYou(d.names[d.players[0]])} · Hinterpfupfige`);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  // accepted this invite before: straight to the duel it gave you, also once the invite is deleted
  const isStranger = !loading && (!d || (!d.players.includes(uid) && d.players.length === 1));
  useEffect(() => {
    if (!isStranger) return;
    let alive = true;
    getDoc(doc(db, 'duels', getCopyId(id, uid))).then(s => { if (alive && s.exists()) go(`/d/${s.id}`, true); }, () => {});
    return () => { alive = false; };
  }, [isStranger, id, uid]);

  if (loading) return <Page><p className="notice">{t.loadingDuel}</p></Page>;
  if (!d) return <Page><p className="notice bad">{error === 'unavailable' ? t.duelUnavailable : error ?? t.duelNotFound}</p><Link to="/" className="btn">{t.home}</Link></Page>;
  if (!d.players.includes(uid)) return <JoinView d={d} uid={uid} />;

  const o = getOpponent(d, uid);
  const oName = o ? d.names[o] : null;
  const action = getNextAction(d, uid);
  const sb = getScoreboard(d, uid);
  const duelKeys = getDuelTownKeys(d, uid);
  const missed = d.status === 'done' && pile ? pile.filter(x => duelKeys.has(toTownKey(x))).length : 0;
  // the invite this duel is, or was copied from, and the duels it gave me so far
  const invite = d.invite ?? id;
  const copies = mine?.filter(c => c.invite === invite) ?? [];
  const openInvite = d.invite ? mine?.find(x => x.id === d.invite) : undefined;
  // asked for already, by either: the button leads there, the opponent's settings and all
  const rematch = mine?.find(x => x.rematchOf === id);

  return (
    <Page>
      <div className="vs">
        <div className="side"><span>{d.names[uid]}</span><b>{sb.me}</b><small>{formatNumber(sb.mePts)} {t.pts}</small></div>
        <div className="colon">:</div>
        <div className="side them"><span>{oName ?? (d.invitee ? `${d.invitee}?` : '?')}</span><b>{sb.them}</b><small>{formatNumber(sb.themPts)} {t.pts}</small></div>
      </div>
      <p className="status">{getStatusText(d, uid, t)}</p>
      <div className="actions">
        {action?.kind === 'play' && <Link to={`/d/${id}/play`} className="btn primary">{t.playRound(action.r + 1)}</Link>}
        {action?.kind === 'start' && <button className="btn primary" onClick={() => handleStart(action.r)} disabled={busy}>{t.startRound(action.r + 1)}</button>}
        {d.status === 'open' && <ShareButton d={d} primary={!action} />}
        {d.status === 'active' && d.turn === o && <ShareButton d={d} nudge={oName!} />}
        {d.status === 'done' && o && <Link to={rematch ? `/d/${rematch.id}` : `/d/${id}/rematch`} className="btn primary">{t.rematch}</Link>}
        {missed > 0 && <Link to={`/d/${id}/misses`} className="btn">{t.practiseMisses(formatNumber(missed))}</Link>}
        {(d.status === 'open' || d.turn === o) && <PushButton uid={uid} />}
      </div>
      {d.status === 'open' && <p className="worth">{t.shareHint}</p>}
      {d.status === 'open' && <Accepted copies={copies} />}
      {openInvite && <p className="worth"><Link to={`/d/${invite}`}>{getInviteLabel(openInvite, t)}</Link>: {t.rowAccepted(copies.length)}</p>}
      <RoundsTable d={d} uid={uid} />
      <p className="worth">{describe(d.settings, t)}</p>
      {d.status === 'open' && d.createdBy === uid &&
        <p><button className="linkbtn" onClick={() => setAsking(true)}>{t.deleteInvite}</button></p>}
      {d.status === 'active' && !abandoning &&
        <p><button className="linkbtn" onClick={() => setAsking(true)}>{t.abandonDuel}</button></p>}
      {asking && d.status === 'open' &&
        <ConfirmDialog title={t.deleteInviteAsk} text={copies.length ? t.deleteInviteKeepsDuels : t.deleteInviteText}
          confirm={t.deleteInvite} cancel={t.keepInvite} onConfirm={handleDelete} onClose={() => setAsking(false)} />}
      {asking && d.status === 'active' &&
        <ConfirmDialog title={t.abandonAsk} text={hasPlayed(d) ? t.abandonLoses : t.abandonNoLoss}
          confirm={t.abandonDuel} cancel={t.keepPlaying} onConfirm={handleAbandon} onClose={() => setAsking(false)} />}
    </Page>
  );

  async function handleStart(r: number) {
    setBusy(true);
    try {
      await startRound(id, uid, r);
      go(`/d/${id}/play`);
    } catch {
      setBusy(false);
    }
  }

  async function handleDelete() {
    go('/', true); // first: the delete shows locally at once, this page would flash "not found" until the server confirms
    await deleteDoc(doc(db, 'duels', id));
  }

  async function handleAbandon() {
    setAsking(false);
    // hidden, not reset: a transaction isn't applied locally, the ended duel only arrives with the next snapshot
    setAbandoning(true);
    try {
      await abandonDuel(id, uid);
    } catch {
      setAbandoning(false);
    }
  }
}

function getStatusText(d: Duel, uid: string, t: Dict) {
  const o = getOpponent(d, uid);
  if (d.abandonedBy) {
    const won = !!getOutcome(d).winner;
    if (d.abandonedBy === uid) return won ? t.statusYouForfeited : t.statusYouAbandoned;
    const name = d.names[d.abandonedBy]; // none after a guest moved its seat to a Google account
    return !name ? `${t.abandoned}.` : won ? t.statusTheyForfeited(name) : t.statusTheyAbandoned(name);
  }
  if (d.status === 'done') {
    const { winner: w, by } = getOutcome(d);
    if (!w) return t.statusDraw;
    const me = getTotals(d, uid), them = getTotals(d, o!);
    if (w === uid) {
      if (by === 'rounds') return t.statusWon;
      return by === 'pts' ? t.statusWonOnPoints(formatNumber(me.pts), formatNumber(them.pts)) : t.statusWonFaster(formatSecs(me.ms), formatSecs(them.ms));
    }
    if (by === 'rounds') return t.statusLost(d.names[w]);
    return by === 'pts' ? t.statusLostOnPoints(d.names[w], formatNumber(them.pts), formatNumber(me.pts))
      : t.statusLostSlower(d.names[w], formatSecs(them.ms), formatSecs(me.ms));
  }
  if (d.turn === uid) return t.statusYourTurn;
  if (!o) return d.rounds.length ? t.statusWaitingAccept : t.statusPlayFirst;
  return t.statusWaitingFor(d.names[o]);
}

function RoundsTable({ d, uid }: { d: Duel; uid: string }) {
  const t = useT();
  const ago = useAgo();
  const o = getOpponent(d, uid);
  const [from] = useState(getPreviousPath); // back from its map: the round stays open, the town marked
  const lastPlayed = d.rounds.findLastIndex((_, r) => isRoundDone(d, uid, r));
  return (
    <ol className="rounds">
      <li className="rhead rcols" aria-hidden="true"><span /><span className="rv">{d.names[uid]}</span><span className="rv">{o ? d.names[o] : '?'}</span></li>
      {Array.from({ length: d.settings.rounds }, (_, r) => {
        const mine = isRoundDone(d, uid, r), theirs = isRoundDone(d, o, r);
        const both = mine && theirs;
        const me = getGuesses(d, uid, r), them = o ? getGuesses(d, o, r) : [];
        const won = getRoundWinner(d, r);
        const mt = getTally(me), tt = getTally(them);
        const at = Math.max(0, ...[...me, ...them].map(g => g.at ?? 0)); // the round's last guess, by either
        // equal points: time decided, so show it
        const time = (x: typeof mt) => both && mt.pts === tt.pts && <small>{formatClock(x.ms)}</small>;
        const head = (
          <>
            <span className="rlabel"><span className="rl">{t.roundN(r + 1)}</span>{at > 0 && <small className="rago">{ago(at)}</small>}</span>
            <span className={'rv' + (both && won === uid ? ' rwin' : '')}>{mine ? formatNumber(mt.pts) : me.length ? '…' : '–'}{time(mt)}</span>
            <span className={'rv' + (both && won === o ? ' rwin' : '')}>{both ? formatNumber(tt.pts) : theirs ? <span title={t.playedHidden}>✓</span> : '–'}{time(tt)}</span>
          </>
        );
        const notes = <RoundNotes d={d} uid={uid} r={r} canWrite={r === lastPlayed} />;
        if (!mine) return <li key={r}><div className="rhead">{head}</div>{notes}</li>;
        return (
          <li key={r}>
            <details open={from.startsWith(`/d/${d.id}/r/${r + 1}/`)}>
              <summary className="rhead">{head}</summary>
              <ul className="rtowns">
                {d.rounds[r].towns.map((town, j) => {
                  const to = `/d/${d.id}/r/${r + 1}/${j + 1}`;
                  return <li key={j}><Link to={to} className={to === from ? 'seen' : undefined}>
                    <span>{town.name}<small>{getCodeToAdd(town.name, town.c)}</small></span>
                    <Cell g={me[j]} />
                    <Cell g={both ? them[j] : undefined} />
                  </Link></li>;
                })}
              </ul>
            </details>
            {notes}
          </li>
        );
      })}
    </ol>
  );
}

function Cell({ g }: { g?: { pts: number; d: number | null; timedOut?: true } }) {
  const t = useT();
  if (!g) return <span className="rv" />;
  return <span className="rv"><b className={getTone(g.pts)}>{g.pts}</b><small>{g.d != null ? formatKm(g.d) : g.timedOut ? t.timeUpShort : t.skipped}</small></span>;
}

// who took the invite so far, each into their own duel
function Accepted({ copies }: { copies: Duel[] }) {
  const t = useT();
  if (!copies.length) return null;
  return (
    <p className="worth">
      {t.acceptedBy} {copies.map((c, k) => <Fragment key={c.id}>{k > 0 && ', '}<Link to={`/d/${c.id}`}>{c.names[c.players[1]]}</Link></Fragment>)}
    </p>
  );
}

function JoinView({ d, uid }: { d: Duel; uid: string }) {
  const t = useT();
  const [error, setError] = useState(false);
  const creator = d.names[d.players[0]];
  if (d.players.length > 1) {
    return <Page><p className="notice">{t.duelFull}</p><Link to="/new" className="btn primary">{t.startYourOwn}</Link></Page>;
  }
  return (
    <Landing brand eyebrow={t.inviteEyebrow} sign={t.challengesYou(creator)} facts={<span>{describe(d.settings, t)}</span>}>
      <p className="lead">{t.joinLead}</p>
      <NameGate prompt={t.joinNickPrompt}>
        <div className="actions"><button className="btn primary" onClick={handleAccept}>{t.acceptDuel}</button></div>
      </NameGate>
      {error && <p className="notice bad">{t.joinFailed}</p>}
    </Landing>
  );

  async function handleAccept() {
    try {
      const copy = await acceptInvite(d.id, uid, getName());
      go(getNextAction(copy, uid) ? `/d/${copy.id}/play` : `/d/${copy.id}`);
    } catch {
      setError(true);
    }
  }
}
