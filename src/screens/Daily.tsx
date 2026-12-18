import { useState, type CSSProperties } from 'react';
import { Game } from '../components/Game';
import { Page, Segmented } from '../components/Page';
import { share, useCopied } from '../components/ShareButton';
import {
  BUCKETS, DAILY_TIME_LIMIT, DAILY_TOWNS, getBucket, getDailyTowns, getStreaks, getToday, getTopPercent, isFinished, saveDailyGuess,
  startDaily, sumPlays, useDailies, useDailyCounts, type DailyCounts, type DailyMode, type DailyPlay,
} from '../daily';
import { formatNumber, getTally, getTone, MAX_POINTS } from '../geo';
import { HREFLANG, useLang, useT } from '../i18n';
import { Link, useTitle } from '../router';

const BARS = 10;
const TONE_EMOJI: Record<ReturnType<typeof getTone>, string> = { good: '🟩', mid: '🟨', bad: '🟥' };

export function Daily({ uid }: { uid: string }) {
  const t = useT();
  const lang = useLang();
  // a play running past midnight stays on its day
  const [{ day, towns }] = useState(() => {
    const today = getToday();
    return { day: today, towns: getDailyTowns(today) };
  });
  const plays = useDailies(uid);
  const counts = useDailyCounts(day);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = plays?.find(p => p.day === day);

  if (!plays) return <Page><p className="notice">{t.loading}</p></Page>;
  if (!play) return <ModePick starting={starting} error={error} onPick={handlePick} />;

  const hard = play.mode === 'hard';
  const modeName = hard ? t.dailyHard : t.dailyNormal;
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString(HREFLANG[lang], { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const { pts, ms } = getTally(play.guesses);
  const top = counts && isFinished(play) ? getTopPercent(counts[play.mode], pts, ms) : null;
  const streaks = getStreaks(plays, day);

  return (
    <Game
      towns={towns}
      saved={play.guesses}
      onGuess={(g, idx) => saveDailyGuess(uid, day, idx, g)}
      heading={t.dailyHeading(date, modeName)}
      canton=""
      timeLimit={DAILY_TIME_LIMIT[play.mode]}
      timerKey={`daily:${day}`}
      fairPlay
      lockedBase={hard ? 'noname' : undefined}
      lockFailActions={<Link to="/" className="btn">{t.home}</Link>}
      noHints={hard}
      summaryNote={<>
        {top !== null && <div className="best">{t.dailyTop(top, modeName)}</div>}
        <div className="best">{t.dailyStreak(streaks.current, streaks.played, streaks.longest)}</div>
      </>}
      stats={counts && <Distribution counts={counts} mode={play.mode} pts={pts} />}
      doneActions={<>
        <ShareResult play={play} title={`Hinterpfupfige ${date} · ${modeName}`} top={top} />
        <Link to="/practice" className="btn">{t.practice}</Link>
      </>}
    />
  );

  function handlePick(mode: DailyMode) {
    setStarting(true);
    setError(null);
    startDaily(uid, day, mode)
      .catch(e => setError((e as Error).message))
      .finally(() => setStarting(false));
  }
}

function ModePick({ starting, error, onPick }: { starting: boolean; error: string | null; onPick: (mode: DailyMode) => void }) {
  const t = useT();
  useTitle(`${t.daily} · Hinterpfupfige`);
  return (
    <Page>
      <h2>{t.daily}</h2>
      <p className="lead">{t.dailyIntro}</p>
      <div className="mode-row">
        <button className="mode" disabled={starting} onClick={() => onPick('normal')}><b>{t.dailyNormal}</b> <span>{t.dailyNormalPitch}</span></button>
        <button className="mode" disabled={starting} onClick={() => onPick('hard')}><b>{t.dailyHard}</b> <span>{t.dailyHardPitch}</span></button>
      </div>
      <p className="worth">{t.dailyOneTry}</p>
      {error && <p className="notice bad">{t.startFailed(error)}</p>}
    </Page>
  );
}

// the day's plays by score, in your mode or the other one, yours highlighted; hover or tap a column for its count
function Distribution({ counts, mode, pts }: { counts: DailyCounts; mode: DailyMode; pts: number }) {
  const t = useT();
  const [shownMode, setShownMode] = useState(mode);
  const perBar = BUCKETS / BARS;
  const step = DAILY_TOWNS * MAX_POINTS / BARS;
  const bars = Array.from({ length: BARS }, (_, k) => sumPlays(counts[shownMode].filter(c => Math.floor(c.bucket / perBar) === k)));
  const mine = shownMode === mode ? Math.floor(getBucket(pts) / perBar) : -1;
  const [picked, setPicked] = useState<number | null>(null); // else yours, which can still move: the last guess may arrive after mount
  const shown = picked ?? (mine < 0 ? null : mine);
  const max = Math.max(...bars);
  if (!max && shownMode === mode) return null;
  return (
    <figure className="dist" onPointerLeave={() => setPicked(null)}>
      <figcaption className="dist-head">
        <span className="eyebrow">{t.distTitle}</span>
        <Segmented label={t.distTitle} value={shownMode} onChange={handleMode}
          options={[{ value: 'normal', label: t.dailyNormal }, { value: 'hard', label: t.dailyHard }]} />
      </figcaption>
      <div className="dist-bars">
        {bars.map((n, k) => (
          <button key={k} type="button" className={k === mine ? 'mine' : undefined} style={{ '--h': n ? Math.max(n / max, 0.04) : 0 } as CSSProperties}
            aria-label={`${getRange(k)}: ${t.players(n)}`} aria-pressed={k === shown}
            onPointerEnter={() => setPicked(k)} onFocus={() => setPicked(k)} onClick={() => setPicked(k)} />
        ))}
      </div>
      <div className="dist-axis" aria-hidden="true">
        {[0, 2, 4, 6, 8, 10].map(k => <span key={k} style={{ left: `${k * 10}%` }}>{formatNumber(k * step)}</span>)}
      </div>
      <p className="worth">
        {shown == null ? <b>{t.players(sumPlays(counts[shownMode]))}</b> : <>{getRange(shown)}: <b>{t.players(bars[shown])}</b></>}
        {shown === mine && ` · ${t.you}`}
      </p>
    </figure>
  );

  function handleMode(m: DailyMode) {
    setShownMode(m);
    setPicked(null);
  }

  function getRange(k: number) {
    const to = k === BARS - 1 ? DAILY_TOWNS * MAX_POINTS : (k + 1) * step - 1;
    return `${formatNumber(k * step)}–${formatNumber(to)} ${t.pts}`;
  }
}

function ShareResult({ play, title, top }: { play: DailyPlay; title: string; top: number | null }) {
  const t = useT();
  const [copied, markCopied] = useCopied();
  return <button className="btn primary" onClick={handleShare}>{copied ? t.copied : t.shareResult}</button>;

  async function handleShare() {
    const score = `${formatNumber(getTally(play.guesses).pts)} / ${formatNumber(DAILY_TOWNS * MAX_POINTS)}`;
    const text = [title, play.guesses.map(g => TONE_EMOJI[getTone(g.pts)]).join(''), top !== null ? `${score} · Top ${top}%` : score].join('\n');
    if (await share(text, `${location.origin}/daily`, '\n')) markCopied();
  }
}
