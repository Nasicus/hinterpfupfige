import { useState } from 'react';
import { Landing } from '../components/Landing';
import { Safe } from '../components/Safe';
import { getInviteLabel, getOpponent, getScoreboard, useMyDuels, getWinner, type Duel } from '../duel';
import { HREFLANG, LangLinks, useLang, useT, type Dict, type Lang } from '../i18n';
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
  // an invite someone took is reached from the duels it gave (DuelView), those are what's listed
  const taken = new Set(duels?.map(d => d.invite));
  const listed = duels?.filter(d => !taken.has(d.id)) ?? [];
  const yourTurn = listed.filter(d => d.turn === uid);
  const waiting = listed.filter(d => d.status !== 'done' && d.turn !== uid);
  const done = listed.filter(d => d.status === 'done');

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
          <DuelList title={t.listYourTurn} duels={yourTurn} uid={uid} />
          <DuelList title={t.listWaiting} duels={waiting} uid={uid} />
          <DuelList title={t.listFinished} duels={done} uid={uid} limit={3} />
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
function DuelList({ title, duels, uid, limit }: { title: string; duels: Duel[]; uid: string; limit?: number }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!duels.length) return null;
  const shown = all || !limit ? duels : duels.slice(0, limit);
  return (
    <section className="duels">
      <div className="eyebrow">{title}</div>
      <ul>
        {shown.map(d => <Safe key={d.id}><DuelRow d={d} uid={uid} /></Safe>)}
      </ul>
      {shown.length < duels.length && <button className="linkbtn" onClick={() => setAll(true)}>{t.showAll(duels.length)}</button>}
    </section>
  );
}

function DuelRow({ d, uid }: { d: Duel; uid: string }) {
  const t = useT();
  const lang = useLang();
  const o = getOpponent(d, uid);
  const sb = getScoreboard(d, uid);
  return (
    <li>
      <Link to={`/d/${d.id}`} className="duelrow">
        <span className="who">{o ? d.names[o] : <i>{getInviteLabel(d, t)}</i>}<small>{getStatus(d, uid, t)}</small></span>
        <span className="when">
          {o && <span className="score">{sb.me} : {sb.them}</span>}
          <small>{formatAgo(o ? d.updatedAt : d.createdAt, t, lang)}</small>
        </span>
      </Link>
    </li>
  );
}

function getStatus(d: Duel, uid: string, t: Dict) {
  const o = getOpponent(d, uid);
  if (d.abandonedBy) return t.abandoned;
  if (d.status === 'done') {
    const w = getWinner(d);
    return w === uid ? t.youWon : w ? t.theyWon(d.names[w]) : t.draw;
  }
  const r = t.rowRound(Math.max(d.rounds.length, 1), d.settings.rounds);
  if (d.turn === uid) return `${r} · ${t.rowYourTurn}`;
  if (!o) return `${r} · ${t.rowWaitingAccept}`;
  return `${r} · ${t.rowWaitingFor(d.names[o])}`;
}

// relative within a week, a date before; null is a write still pending
function formatAgo(ts: Duel['updatedAt'], t: Dict, lang: Lang) {
  const ms = ts?.toMillis() ?? Date.now();
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return t.justNow;
  if (min < 60) return t.ago(min, 'min');
  if (min < 24 * 60) return t.ago(Math.floor(min / 60), 'h');
  if (min < 7 * 24 * 60) return t.ago(Math.floor(min / (24 * 60)), 'd');
  const date = new Date(ms);
  const year = date.getFullYear() !== new Date().getFullYear() ? '2-digit' : undefined;
  return date.toLocaleDateString(HREFLANG[lang], { day: 'numeric', month: 'short', year });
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
