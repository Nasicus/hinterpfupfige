import { AccountBox } from '../components/AccountBox';
import { Landing } from '../components/Landing';
import { getOpponent, getScoreboard, useMyDuels, getWinner, type Duel } from '../duel';
import { formatNumber } from '../geo';
import { useT, type Dict } from '../i18n';
import { Link, useTitle } from '../router';

export function Home({ uid, email }: { uid: string | null; email: string | null }) {
  const t = useT();
  useTitle(t.seoTitle);
  const duels = useMyDuels(uid);
  const yourTurn = duels?.filter(d => d.turn === uid) ?? [];
  const waiting = duels?.filter(d => d.status !== 'done' && d.turn !== uid) ?? [];
  const done = duels?.filter(d => d.status === 'done') ?? [];

  // the sign's facts line, like in the game: the place doesn't exist
  const facts = <><span>{t.inhabitants('0')}</span><span className="cant unknown">{t.cantonUnknown}</span></>;
  return (
    <Landing sign="Hinterpfupfige" facts={facts}>
      {uid && <DuelList title={t.listYourTurn} duels={yourTurn} uid={uid} />}
      <p className="lead">{t.lead}</p>
      <div className="actions">
        <Link to="/new" className="btn primary">{t.newDuel}</Link>
        <Link to="/practice" className="btn">{t.practice}</Link>
      </div>
      {uid && duels === null && <p className="notice">{t.loadingDuels}</p>}
      {duels?.length === 0 && <p className="notice">{t.noDuels}</p>}
      {uid && <>
        <DuelList title={t.listWaiting} duels={waiting} uid={uid} />
        <DuelList title={t.listFinished} duels={done} uid={uid} />
      </>}
      {uid && duels && <AccountBox email={email} guestDuels={duels.length} />}
    </Landing>
  );
}

function DuelList({ title, duels, uid }: { title: string; duels: Duel[]; uid: string }) {
  const t = useT();
  if (!duels.length) return null;
  return (
    <section className="duels">
      <div className="eyebrow">{title}</div>
      <ul>
        {duels.map(d => {
          const o = getOpponent(d, uid);
          const sb = getScoreboard(d, uid);
          return (
            <li key={d.id}>
              <Link to={`/d/${d.id}`} className="duelrow">
                <span className="who">{o ? d.names[o] : <i>{t.nobodyYet}</i>}<small>{getStatus(d, uid, t)}</small></span>
                <span className="score">{formatNumber(sb.me)} : {formatNumber(sb.them)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function getStatus(d: Duel, uid: string, t: Dict) {
  const o = getOpponent(d, uid);
  if (d.status === 'done') {
    const w = getWinner(d);
    return w === uid ? t.youWon : w ? t.theyWon(d.names[w]) : t.draw;
  }
  const r = t.rowRound(Math.max(d.rounds.length, 1), d.settings.rounds);
  if (d.turn === uid) return `${r} · ${t.rowYourTurn}`;
  if (!o) return `${r} · ${t.rowWaitingAccept}`;
  return `${r} · ${t.rowWaitingFor(d.names[o])}`;
}
