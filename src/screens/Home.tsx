import { useState } from 'react';
import { Landing } from '../components/Landing';
import { Safe } from '../components/Safe';
import { getOpponent, getScoreboard, useMyDuels, getWinner, type Duel } from '../duel';
import { LangLinks, useT, type Dict } from '../i18n';
import { Link, useTitle } from '../router';
import { getPracticeSettings, useBest } from '../best';
import { getProgress, getSettingScope, getTourName, useTours } from '../tour';
import { formatNumber } from '../geo';
import { CNAMES, CODES, DATA_YEAR, T } from '../data';
import { CantonLinks } from './Canton';

export function Home({ uid }: { uid: string | null }) {
  const t = useT();
  const n = formatNumber(T.length);
  useTitle(t.seoTitle(n));
  const duels = useMyDuels(uid);
  const yourTurn = duels?.filter(d => d.turn === uid) ?? [];
  const waiting = duels?.filter(d => d.status !== 'done' && d.turn !== uid) ?? [];
  const done = duels?.filter(d => d.status === 'done') ?? [];
  const accepted = new Map<string, number>(); // per invite, how many took it
  for (const d of duels ?? []) if (d.invite) accepted.set(d.invite, (accepted.get(d.invite) ?? 0) + 1);

  return (
    <Landing sign="Hinterpfupfige" tagline="Wo isch das Kaff?" back={t.nameNote(n)} heading={t.homeHeading(n)}
      more={<><CantonLinks /><Faq /></>} footer={<LangLinks />}>
      <p className="lead">{t.homeIntro}</p>
      {/* the spaces between <b> and <span> keep the prerendered text readable for crawlers; flex drops them visually */}
      <section className="modes">
        <h2 className="group">{t.modesTogether}</h2>
        <Link to="/new" className="mode mode-duel"><b>{t.newDuel}</b> <span>{t.duelPitch}</span></Link>
        {uid && duels === null && <p className="notice">{t.loadingDuels}</p>}
        {duels?.length === 0 && <p className="notice">{t.noDuels}</p>}
        {uid && <>
          <DuelList title={t.listYourTurn} duels={yourTurn} uid={uid} accepted={accepted} />
          <DuelList title={t.listWaiting} duels={waiting} uid={uid} accepted={accepted} />
          <DuelList title={t.listFinished} duels={done} uid={uid} accepted={accepted} limit={3} />
        </>}
        <h2 className="group">{t.modesAlone}</h2>
        <div className="mode-row">
          <Link to="/practice" className="mode"><b>{t.practice}</b> <span>{t.practicePitch}</span>{uid && <PracticeRecord uid={uid} />}</Link>
          <Link to="/tour" className="mode"><b>{t.tour}</b> <span>{t.tourPitch}</span>{uid && <TourMeter uid={uid} />}</Link>
        </div>
      </section>
    </Landing>
  );
}

function Faq() {
  const t = useT();
  return (
    <section className="faq" aria-labelledby="faq">
      <h2 id="faq" className="eyebrow">{t.faqTitle}</h2>
      <div>{t.faq(getFacts()).map(f => <div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>)}</div>
    </section>
  );
}

function getFacts() {
  const counts = CODES.map((_, c) => T.filter(t => t.c === c).length);
  const max = Math.max(...counts), min = Math.min(...counts);
  const largest = T[0]; // T is sorted by population
  return {
    n: formatNumber(T.length), year: DATA_YEAR,
    largest: largest.name, largestPop: formatNumber(largest.pop),
    most: CNAMES[counts.indexOf(max)], mostN: formatNumber(max),
    fewest: CNAMES.filter((_, c) => counts[c] === min), fewestN: formatNumber(min),
  };
}

// limit: newest first, the rest behind a button
function DuelList({ title, duels, uid, accepted, limit }: { title: string; duels: Duel[]; uid: string; accepted: Map<string, number>; limit?: number }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!duels.length) return null;
  const shown = all || !limit ? duels : duels.slice(0, limit);
  return (
    <section className="duels">
      <div className="eyebrow">{title}</div>
      <ul>
        {shown.map(d => <Safe key={d.id}><DuelRow d={d} uid={uid} accepted={accepted.get(d.id) ?? 0} /></Safe>)}
      </ul>
      {shown.length < duels.length && <button className="linkbtn" onClick={() => setAll(true)}>{t.showAll(duels.length)}</button>}
    </section>
  );
}

function DuelRow({ d, uid, accepted }: { d: Duel; uid: string; accepted: number }) {
  const t = useT();
  const o = getOpponent(d, uid);
  const sb = getScoreboard(d, uid);
  return (
    <li>
      <Link to={`/d/${d.id}`} className="duelrow">
        <span className="who">{o ? d.names[o] : <i>{t.yourInvite}</i>}<small>{getStatus(d, uid, accepted, t)}</small></span>
        <span className="score">{sb.me} : {sb.them}</span>
      </Link>
    </li>
  );
}

function getStatus(d: Duel, uid: string, accepted: number, t: Dict) {
  const o = getOpponent(d, uid);
  if (d.abandonedBy) return t.abandoned;
  if (d.status === 'done') {
    const w = getWinner(d);
    return w === uid ? t.youWon : w ? t.theyWon(d.names[w]) : t.draw;
  }
  const r = t.rowRound(Math.max(d.rounds.length, 1), d.settings.rounds);
  if (d.turn === uid) return `${r} · ${t.rowYourTurn}`;
  if (!o) return `${r} · ${accepted ? t.rowAccepted(accepted) : t.rowWaitingAccept}`;
  return `${r} · ${t.rowWaitingFor(d.names[o])}`;
}

// the progress of the tour last played; nothing before the first town
function TourMeter({ uid }: { uid: string }) {
  const t = useT();
  const tour = useTours(uid)?.[0];
  if (!tour) return null;
  const { seen, total } = getProgress(tour.scope, tour.seen);
  return <>
    <i className="meter"><i style={{ width: `${seen / total * 100}%` }} /></i>
    <small>{getTourName(tour.scope, t)}: {t.tourStatus(formatNumber(seen), formatNumber(total), tour.cycles)}</small>
  </>;
}

// the best round for the practice setting last played; nothing before the first round
function PracticeRecord({ uid }: { uid: string }) {
  const t = useT();
  const { minPop, canton } = getPracticeSettings();
  const best = useBest(uid, getSettingScope(minPop, canton));
  return best ? <small>{t.recordIs(formatNumber(best))}</small> : null;
}
