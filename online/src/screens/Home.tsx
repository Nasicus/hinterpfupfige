import { AccountBox } from '../components/AccountBox';
import { Landing } from '../components/Landing';
import { getOpponent, getScoreboard, useMyDuels, getWinner, type Duel } from '../duel';
import { useT, type Dict } from '../i18n';
import { Link, useTitle } from '../router';
import { getPracticeSettings, useBest } from '../best';
import { getSettingScope, getTourSettings, toTownKey, useTour } from '../tour';
import { getPool } from '../data';
import { formatNumber } from '../geo';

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
      <p className="lead">Wo isch das Kaff?</p>
      {/* the spaces between <b> and <span> keep the prerendered text readable for crawlers; flex drops them visually */}
      <section className="modes">
        <div className="eyebrow">{t.modesTogether}</div>
        <Link to="/new" className="mode mode-duel"><b>{t.newDuel}</b> <span>{t.duelPitch}</span></Link>
        <div className="eyebrow">{t.modesAlone}</div>
        <div className="mode-row">
          <Link to="/practice" className="mode"><b>{t.practice}</b> <span>{t.practicePitch}</span>{uid && <PracticeRecord uid={uid} />}</Link>
          <Link to="/tour" className="mode"><b>{t.tour}</b> <span>{t.tourPitch}</span>{uid && <TourMeter uid={uid} />}</Link>
        </div>
      </section>
      {uid && duels === null && <p className="notice">{t.loadingDuels}</p>}
      {duels?.length === 0 && <p className="notice">{t.noDuels}</p>}
      {uid && <>
        <DuelList title={t.listWaiting} duels={waiting} uid={uid} />
        <DuelList title={t.listFinished} duels={done} uid={uid} />
      </>}
      {uid && <AccountBox email={email} />}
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
                <span className="score">{sb.me} : {sb.them}</span>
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

// the tour's progress for the scope last played, as a bar; nothing before the first town
function TourMeter({ uid }: { uid: string }) {
  const t = useT();
  const { minPop, canton } = getTourSettings();
  const tour = useTour(uid, getSettingScope(minPop, canton));
  if (!tour || (!tour.seen.length && !tour.cycles)) return null;
  const pool = new Set(getPool(minPop, canton).map(toTownKey));
  const seen = tour.seen.filter(k => pool.has(k)).length;
  return <>
    <i className="meter"><i style={{ width: `${seen / pool.size * 100}%` }} /></i>
    <small>{t.tourStatus(formatNumber(seen), formatNumber(pool.size), tour.cycles)}</small>
  </>;
}

// the best round for the practice setting last played; nothing before the first round
function PracticeRecord({ uid }: { uid: string }) {
  const t = useT();
  const { minPop, canton } = getPracticeSettings();
  const best = useBest(uid, getSettingScope(minPop, canton));
  return best ? <small>{t.recordIs(formatNumber(best))}</small> : null;
}
