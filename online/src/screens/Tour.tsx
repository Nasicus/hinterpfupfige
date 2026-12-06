import { useMemo, useState } from 'react';
import { Game } from '../components/Game';
import { Page } from '../components/Page';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { getPool } from '../data';
import { formatNumber, sample, toSnap, type Snap } from '../geo';
import { useT } from '../i18n';
import { useTitle } from '../router';
import { getSettingScope, getTourSettings, markSeen, toTownKey, TOUR_KEY, useTour, type TourSettings } from '../tour';

const BATCH = 10;

// The scope is settled on a start page before playing: changing it mid-tour would silently switch to another tour.
export function Tour({ uid }: { uid: string }) {
  const t = useT();
  useTitle(`${t.tour} · Hinterpfupfige`);
  const [s, setS] = useState(getTourSettings);
  const scope = getSettingScope(s.minPop, s.canton);
  const tour = useTour(uid, scope);
  const pool = useMemo(() => getPool(s.minPop, s.canton), [s.minPop, s.canton]);
  const poolKeys = useMemo(() => pool.map(toTownKey), [pool]);
  const poolKeySet = useMemo(() => new Set(poolKeys), [poolKeys]);
  const [batch, setBatch] = useState<{ n: number; towns: Snap[] } | null>(null);
  const [finished, setFinished] = useState(false);

  // keys of Gemeinden gone after a data rebuild don't count
  const seenInPool = tour ? tour.seen.filter(k => poolKeySet.has(k)).length : 0;
  const status = tour && t.tourStatus(formatNumber(seenInPool), formatNumber(pool.length), tour.cycles);

  if (!batch) {
    return (
      <Page>
        <h2>{t.tour}</h2>
        <p className="lead">{t.tourIntro}</p>
        <div className="form">
          <div className="eyebrow">{t.whichTowns}</div>
          <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
          <div className="eyebrow">{t.timeLimit}</div>
          <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
          <p className="worth">{status ? <>{t.tour}: <b>{status}</b></> : t.loading}</p>
          <div className="actions">
            <button className="btn primary" onClick={startBatch} disabled={!tour}>{seenInPool ? t.tourNext : t.tourStart}</button>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Game
      key={batch.n}
      towns={batch.towns}
      saved={[]}
      heading={`${t.tour} · ${status ?? ''}`}
      canton={s.canton}
      timeLimit={s.timeLimit}
      onGuess={(_, idx) => markSeen(uid, scope, toTownKey(batch.towns[idx]), poolKeys).then(done => { if (done) setFinished(true); })}
      doneActions={<>
        {finished && <p className="tour-done">{t.tourDone(pool.length, formatNumber(pool.length))}</p>}
        <button className="btn primary" onClick={startBatch}>{t.tourNext}</button>
        <button className="btn" onClick={() => setBatch(null)}>{t.settings}</button>
      </>}
    />
  );

  // unseen towns first; when none are left (e.g. after merging progress), the whole pool: the next guess completes the tour
  function startBatch() {
    const seen = new Set(tour!.seen);
    const unseen = pool.filter(town => !seen.has(toTownKey(town)));
    setFinished(false);
    setBatch(b => ({ n: (b?.n ?? 0) + 1, towns: sample(unseen.length ? unseen : pool, BATCH).map(toSnap) }));
  }

  function handleSettings(v: TourSettings) {
    setS(v);
    localStorage.setItem(TOUR_KEY, JSON.stringify(v));
  }
}
