import { deleteDoc, doc } from 'firebase/firestore';
import { useState } from 'react';
import { NameGate, Page } from '../components/Page';
import { ShareButton } from '../components/ShareButton';
import { CODES } from '../data';
import {
  createDuel, describe, startRound, getGuesses, joinDuel, getNextAction, getOpponent, isRoundDone, getScoreboard, sumPts, getTotals, useDuel, getWinner, type Duel,
} from '../duel';
import { db, getName } from '../firebase';
import { formatSecs, formatNumber, formatKm, getTone } from '../geo';
import { go, Link } from '../router';

export function DuelView({ id, uid }: { id: string; uid: string }) {
  const { duel: d, error, loading } = useDuel(id);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);

  if (loading) return <Page><p className="notice">Loading duel…</p></Page>;
  if (!d) return <Page><p className="notice bad">{error}</p><Link to="/" className="btn">Home</Link></Page>;
  if (!d.players.includes(uid)) return <JoinView d={d} uid={uid} />;

  const o = getOpponent(d, uid);
  const oName = o ? d.names[o] : null;
  const action = getNextAction(d, uid);
  const sb = getScoreboard(d, uid);

  return (
    <Page>
      <div className="vs">
        <div className="side"><span>{d.names[uid]}</span><b>{formatNumber(sb.me)}</b></div>
        <div className="colon">:</div>
        <div className="side them"><span>{oName ?? '?'}</span><b>{formatNumber(sb.them)}</b></div>
      </div>
      <p className="status">{getStatusText(d, uid)}</p>
      <div className="actions">
        {action?.kind === 'play' && <Link to={`/d/${id}/play`} className="btn primary">Play round {action.r + 1}</Link>}
        {action?.kind === 'start' && <button className="btn primary" onClick={() => handleStart(action.r)} disabled={busy}>Start round {action.r + 1}</button>}
        {d.status === 'open' && <ShareButton id={id} primary={!action} />}
        {d.status === 'active' && d.turn === o && <ShareButton id={id} nudge={oName!} />}
        {d.status === 'done' && o && <button className="btn primary" onClick={handleRematch} disabled={busy}>Rematch</button>}
      </div>
      {d.status === 'open' && <p className="worth">Send the link to whoever you want to play. The first person to open it takes the duel.</p>}
      <RoundsTable d={d} uid={uid} />
      <p className="worth">{describe(d.settings)}</p>
      {d.status === 'open' && d.createdBy === uid &&
        <p><button className="linkbtn" data-armed={armed || undefined} onClick={handleDelete}>{armed ? 'Sure? Click again' : 'Delete duel'}</button></p>}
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

  async function handleRematch() {
    setBusy(true);
    try {
      const nid = await createDuel(uid, getName() || d!.names[uid], d!.settings, { uid: o!, name: oName! });
      go(`/d/${nid}/play`);
    } catch {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 3000); return; }
    await deleteDoc(doc(db, 'duels', id));
    go('/', true);
  }
}

function getStatusText(d: Duel, uid: string) {
  const o = getOpponent(d, uid);
  if (d.status === 'done') {
    const w = getWinner(d);
    const t = getTotals(d, uid), ot = getTotals(d, o!);
    const tie = t.pts === ot.pts ? ` (same points, ${w === uid ? 'you were' : 'they were'} faster: ${formatSecs(t.ms)} vs ${formatSecs(ot.ms)})` : '';
    return w === uid ? `Gwonne! You won${tie}.` : w ? `${d.names[w]} won${tie}. Revanche?` : 'Draw. Exactly the same, unbelievable.';
  }
  if (d.turn === uid) return 'Your turn.';
  if (!o) return d.rounds.length ? 'Waiting for someone to accept.' : 'Play round 1, then send the link.';
  return `Waiting for ${d.names[o]}.`;
}

function RoundsTable({ d, uid }: { d: Duel; uid: string }) {
  const o = getOpponent(d, uid);
  return (
    <ol className="rounds">
      <li className="rhead rcols" aria-hidden="true"><span /><span className="rv">{d.names[uid]}</span><span className="rv">{o ? d.names[o] : '?'}</span></li>
      {Array.from({ length: d.settings.rounds }, (_, r) => {
        const mine = isRoundDone(d, uid, r), theirs = isRoundDone(d, o, r);
        const both = mine && theirs;
        const me = getGuesses(d, uid, r), them = o ? getGuesses(d, o, r) : [];
        const head = (
          <>
            <span className="rl">Round {r + 1}</span>
            <span className="rv">{mine ? formatNumber(sumPts(me)) : me.length ? '…' : '–'}</span>
            <span className="rv">{both ? formatNumber(sumPts(them)) : theirs ? <span title="Played, you'll see it after your round">✓</span> : '–'}</span>
          </>
        );
        if (!both) return <li key={r}><div className="rhead">{head}</div></li>;
        return (
          <li key={r}>
            <details>
              <summary className="rhead">{head}</summary>
              <table>
                <tbody>
                  {d.rounds[r].towns.map((t, j) => (
                    <tr key={j}>
                      <td>{t.name}<small>{CODES[t.c]}</small></td>
                      <Cell g={me[j]} />
                      <Cell g={them[j]} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

function Cell({ g }: { g?: { pts: number; d: number | null } }) {
  if (!g) return <td />;
  return <td className="rv"><b className={getTone(g.pts)}>{g.pts}</b><small>{g.d != null ? formatKm(g.d) : 'skipped'}</small></td>;
}

function JoinView({ d, uid }: { d: Duel; uid: string }) {
  const [error, setError] = useState<string | null>(null);
  const creator = d.names[d.players[0]];
  if (d.players.length > 1) {
    return <Page><p className="notice">This duel already has two players.</p><Link to="/new" className="btn primary">Start your own</Link></Page>;
  }
  return (
    <Page>
      <h2>{creator} challenges you</h2>
      <p className="lead">Same Gemeinden for both of you, closest pin wins. {describe(d.settings)}.</p>
      <NameGate prompt="Pick a nickname to accept">
        <div className="actions"><button className="btn primary" onClick={handleAccept}>Accept duel</button></div>
      </NameGate>
      {error && <p className="notice bad">{error}</p>}
    </Page>
  );

  async function handleAccept() {
    try {
      const next = await joinDuel(d.id, uid, getName());
      if (getNextAction(next, uid)) go(`/d/${d.id}/play`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
}
