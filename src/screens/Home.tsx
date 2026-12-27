import { useEffect, useState } from 'react';
import { Landing } from '../components/Landing';
import { Safe } from '../components/Safe';
import { getInviteLabel, getOpponent, getOutcome, getScoreboard, SHAPE_KEY, useMyDuels, type Duel } from '../duel';
import { LangLinks, useAgo, useT, type Dict } from '../i18n';
import { useMisses } from '../misses';
import { Link, useTitle } from '../router';
import { getBestScope, getPracticeSettings, useBest } from '../best';
import { getToday, isFinished, useDaily } from '../daily';
import { getProgress, getTourName, useTours } from '../tour';
import { formatNumber, getTally } from '../geo';
import { CNAMES, CODES, DATA_YEAR, T } from '../data';
import { CantonLinks } from './Canton';

const SHOWN_FINISHED = 3;
const NBSP = '\u00a0';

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
  const misses = useMisses(uid);
  const shape = uid && duels && JSON.stringify({ uid, rows: [yourTurn.length, waiting.length, done.length] });
  useEffect(() => { if (shape) localStorage.setItem(SHAPE_KEY, shape); }, [shape]);

  return (
    <Landing sign="Hinterpfupfige" tagline="Wo isch das Kaff?" back={t.nameNote(n)} heading={t.homeHeading(n)}
      more={<><CantonLinks /><Faq /></>} footer={<LangLinks />}>
      <p className="lead">{t.homeIntro}</p>
      {/* the spaces between <b> and <span> keep the prerendered text readable for crawlers; flex drops them visually */}
      <section className="modes">
        <Link to="/daily" className="mode mode-daily"><b>{t.daily}</b> <span>{t.dailyPitch}</span><small>{uid ? <DailyToday uid={uid} /> : NBSP}</small></Link>
        <h2 className="group">{t.modesTogether}</h2>
        <Link to="/new" className="mode mode-duel"><b>{t.newDuel}</b> <span>{t.duelPitch}</span></Link>
        {duels === null && (import.meta.env.SSR ? <script dangerouslySetInnerHTML={{ __html: getPreSkeleton(t.noDuels) }} /> : <DuelsLoading uid={uid} />)}
        {duels?.length === 0 && <p className="notice">{t.noDuels}</p>}
        {uid && <>
          <DuelList title={t.listYourTurn} duels={yourTurn} uid={uid} />
          <DuelList title={t.listWaiting} duels={waiting} uid={uid} />
          <DuelList title={t.listFinished} duels={done} uid={uid} limit={SHOWN_FINISHED} />
        </>}
        <h2 className="group">{t.modesAlone}</h2>
        <div className="mode-row">
          <Link to="/practice" className="mode"><b>{t.practice}</b> <span>{t.practicePitch}</span>{uid && <PracticeRecord uid={uid} />}</Link>
          <Link to="/tour" className="mode"><b>{t.tour}</b> <span>{t.tourPitch}</span>{uid && <TourMeter uid={uid} />}</Link>
        </div>
        {!!misses?.length && <Link to="/misses" className="mode"><b>{t.misses}</b> <span>{t.missesInfo}</span><small>{t.missesLeft(formatNumber(misses.length))}</small></Link>}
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

// The lists as they were last time, so they don't push the page down when they arrive. Titles are bars too: a duel
// may have moved to another list since. None last time: most likely still none. Nothing to go by: text, once there's
// an account.
function DuelsLoading({ uid }: { uid: string | null }) {
  const t = useT();
  const rows = getSavedRows(uid);
  if (!rows) return uid && <p className="notice">{t.loadingDuels}</p>;
  if (!rows.some(n => n > 0)) return <p className="notice">{t.noDuels}</p>;
  return <div className="duels-skel">
    <p className="sr-only">{t.loadingDuels}</p>
    {rows.map((n, i) => n > 0 && <section key={i} className="duels" aria-hidden="true">
      <div className="eyebrow"><span className="skel-bar">{NBSP}</span></div>
      <ul>{Array.from({ length: i === 2 ? Math.min(n, SHOWN_FINISHED) : n }, (_, j) => <li key={j} className="duelrow skel">
        <span className="who"><span className="skel-bar">{NBSP}</span><small className="skel-bar">{NBSP}</small></span>
      </li>)}</ul>
      {i === 2 && n > SHOWN_FINISHED && <button className="linkbtn skel-more">{NBSP}</button>}
    </section>)}
  </div>;
}

// uid null: auth is still checking the stored account with the server (slow connections), so whichever saved its shape
function getSavedRows(uid: string | null) {
  const saved = JSON.parse(localStorage.getItem(SHAPE_KEY) ?? 'null') as { uid: string; rows: number[] } | null;
  return saved && (uid === null || saved.uid === uid) ? saved.rows : null;
}

// DuelsLoading in the prerendered page, before the JS arrives; the same markup, by hand
function getPreSkeleton(noDuels: string) {
  return `(() => { try {
  const rows = JSON.parse(localStorage.getItem('${SHAPE_KEY}')).rows;
  const me = document.currentScript;
  if (!rows.some(n => n > 0)) {
    const p = document.createElement('p');
    p.className = 'notice';
    p.textContent = ${JSON.stringify(noDuels).replace(/</g, '\\u003c')};
    return me.before(p);
  }
  const bar = '<span class="skel-bar">&nbsp;</span>';
  const row = '<li class="duelrow skel"><span class="who">' + bar + '<small class="skel-bar">&nbsp;</small></span></li>';
  me.insertAdjacentHTML('beforebegin', '<div class="duels-skel" aria-hidden="true">' + rows.map((n, i) => !n ? '' : '<section class="duels"><div class="eyebrow">' + bar
    + '</div><ul>' + row.repeat(i === 2 ? Math.min(n, ${SHOWN_FINISHED}) : n) + '</ul>'
    + (i === 2 && n > ${SHOWN_FINISHED} ? '<button class="linkbtn skel-more">&nbsp;</button>' : '') + '</section>').join('') + '</div>');
} catch {} })()`;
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
  const ago = useAgo();
  const o = getOpponent(d, uid);
  const sb = getScoreboard(d, uid);
  return (
    <li>
      <Link to={`/d/${d.id}`} className="duelrow">
        <span className="who">{o ? d.names[o] : <i>{getInviteLabel(d, t)}</i>}<small>{getStatus(d, uid, t)}</small></span>
        <span className="when">
          {o && <span className="score">{sb.me} : {sb.them}</span>}
          <small>{ago((o ? d.updatedAt : d.createdAt)?.toMillis() ?? Date.now() /* null: write still pending */)}</small>
        </span>
      </Link>
    </li>
  );
}

function getStatus(d: Duel, uid: string, t: Dict) {
  const o = getOpponent(d, uid);
  if (d.status === 'done') {
    const { winner: w, by } = getOutcome(d);
    if (by === 'abandoned') return w ? `${w === uid ? t.youWon : t.youLost} · ${t.abandoned}` : t.abandoned;
    return w === uid ? t.youWon : w ? t.youLost : t.draw;
  }
  const r = t.rowRound(Math.max(d.rounds.length, 1), d.settings.rounds);
  if (d.turn === uid) return `${r} · ${t.rowYourTurn}`;
  if (!o) return `${r} · ${t.rowWaitingAccept}`;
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

// today's daily: its line is there from the start, prerendered too, so it doesn't push the page down when it fills
function DailyToday({ uid }: { uid: string }) {
  const t = useT();
  const play = useDaily(uid, getToday());
  if (play === undefined) return NBSP;
  if (!play || !isFinished(play)) return t.dailyOpen;
  return t.dailyToday(formatNumber(getTally(play.guesses).pts), play.mode === 'hard' ? t.dailyHard : t.dailyNormal);
}

// the best round for the practice setting last played; nothing before the first round
function PracticeRecord({ uid }: { uid: string }) {
  const t = useT();
  const best = useBest(uid, getBestScope(getPracticeSettings()));
  return best ? <small>{t.recordIs(formatNumber(best))}</small> : null;
}
