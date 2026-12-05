import { Page } from '../components/Page';
import { getOpponent, getScoreboard, useMyDuels, getWinner, type Duel } from '../duel';
import { getName } from '../firebase';
import { formatNumber } from '../geo';
import { Link } from '../router';

export function Home({ uid }: { uid: string }) {
  const duels = useMyDuels(uid);
  const name = getName();
  const yourTurn = duels?.filter(d => d.turn === uid) ?? [];
  const waiting = duels?.filter(d => d.status !== 'done' && d.turn !== uid) ?? [];
  const done = duels?.filter(d => d.status === 'done') ?? [];

  return (
    <Page>
      <section className="hero">
        <p className="lead">Wo isch das Kaff? Challenge a friend to a Gemeinde duel: same towns for both, closest pin wins.</p>
        <div className="actions">
          <Link to="/new" className="btn primary">New duel</Link>
          <Link to="/practice" className="btn">Practice</Link>
        </div>
      </section>
      {duels === null && <p className="notice">Loading your duels…</p>}
      {duels?.length === 0 && <p className="notice">No duels yet. Start one and send the link to someone.</p>}
      <DuelList title="Your turn" duels={yourTurn} uid={uid} />
      <DuelList title="Waiting" duels={waiting} uid={uid} />
      <DuelList title="Finished" duels={done} uid={uid} />
      {name && <p className="worth">Playing as <b>{name}</b> on this device.</p>}
    </Page>
  );
}

function DuelList({ title, duels, uid }: { title: string; duels: Duel[]; uid: string }) {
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
                <span className="who">{o ? d.names[o] : <i>Nobody yet</i>}<small>{getStatus(d, uid)}</small></span>
                <span className="score">{formatNumber(sb.me)} : {formatNumber(sb.them)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function getStatus(d: Duel, uid: string) {
  const o = getOpponent(d, uid);
  if (d.status === 'done') {
    const w = getWinner(d);
    return w === uid ? 'You won' : w ? `${d.names[w]} won` : 'Draw';
  }
  const r = `Round ${Math.max(d.rounds.length, 1)}/${d.settings.rounds}`;
  if (d.turn === uid) return `${r} · your turn`;
  if (!o) return `${r} · waiting for someone to accept`;
  return `${r} · waiting for ${d.names[o]}`;
}
