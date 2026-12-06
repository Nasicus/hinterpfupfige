import { useEffect, useMemo, useRef, useState } from 'react';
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

export function Tour({ uid }: { uid: string }) {
  const t = useT();
  useTitle(`${t.tour} · Hinterpfupfige`);
  const [s, setS] = useState(getTourSettings);
  // the slider sits inside the game, which remounts per batch: apply settings only once the slider rests
  const [applied, setApplied] = useState(s);
  const applyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scope = getSettingScope(applied.minPop, applied.canton);
  const tour = useTour(uid, scope);
  const pool = useMemo(() => getPool(applied.minPop, applied.canton), [applied.minPop, applied.canton]);
  const poolKeys = useMemo(() => pool.map(toTownKey), [pool]);
  const poolKeySet = useMemo(() => new Set(poolKeys), [poolKeys]);
  const [batch, setBatch] = useState<{ n: number; scope: string; towns: Snap[] } | null>(null);
  const [finished, setFinished] = useState(false);

  // a fresh batch once the scope's progress is in, and whenever the scope changes
  useEffect(() => {
    if (tour && batch?.scope !== scope) startBatch();
  }, [tour, scope, batch?.scope]);

  if (!tour || !batch || batch.scope !== scope) return <Page><p className="notice">{t.loading}</p></Page>;
  const seenInPool = tour.seen.filter(k => poolKeySet.has(k)).length; // keys of Gemeinden gone after a data rebuild don't count
  const status = t.tourStatus(formatNumber(seenInPool), formatNumber(pool.length), tour.cycles);

  return (
    <Game
      key={batch.n}
      towns={batch.towns}
      saved={[]}
      heading={`${t.tour} · ${status}`}
      canton={applied.canton}
      timeLimit={applied.timeLimit}
      onGuess={(_, idx) => markSeen(uid, batch.scope, toTownKey(batch.towns[idx]), poolKeys).then(done => { if (done) setFinished(true); })}
      settings={<>
        <div className="eyebrow">{t.whichTowns}</div>
        <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
        <div className="eyebrow">{t.timeLimit}</div>
        <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
      </>}
      doneActions={<>
        {finished && <p className="tour-done">{t.tourDone(pool.length, formatNumber(pool.length))}</p>}
        <button className="btn primary" onClick={startBatch}>{t.tourNext}</button>
      </>}
    />
  );

  // unseen towns first; when none are left (e.g. after merging progress), the whole pool: the next guess completes the tour
  function startBatch() {
    const seen = new Set(tour!.seen);
    const unseen = pool.filter(town => !seen.has(toTownKey(town)));
    setFinished(false);
    setBatch(b => ({ n: (b?.n ?? 0) + 1, scope, towns: sample(unseen.length ? unseen : pool, BATCH).map(toSnap) }));
  }

  function handleSettings(v: TourSettings) {
    setS(v);
    localStorage.setItem(TOUR_KEY, JSON.stringify(v));
    clearTimeout(applyTimer.current);
    applyTimer.current = setTimeout(() => {
      setApplied(v);
      setBatch(b => b && { ...b, scope: '' }); // also a new batch when only the time limit changed
    }, 600);
  }
}
