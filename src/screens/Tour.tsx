import { useState } from 'react';
import { takeCantonFromUrl } from '../cantons';
import { CantonStepPicker } from '../components/CantonStepPicker';
import { Game } from '../components/Game';
import { HintsPicker } from '../components/HintsPicker';
import { Page } from '../components/Page';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { formatLimit, formatNumber, hasCantonStep, sample, toSnap, type Guess, type Snap } from '../geo';
import { useT } from '../i18n';
import { useTitle } from '../router';
import {
  getProgress, getScopePool, getSettingScope, getTourName, getTourSettings, markSeen, parseScope, toTownKey, TOUR_KEY, useTours,
  type Tour as TourData, type TourSettings,
} from '../tour';

const BATCH = 10;

type Play = { n: number; scope: string; timeLimit: number; towns: Snap[]; hardHints: boolean; bySettings: boolean };

export function Tour({ uid }: { uid: string }) {
  const t = useT();
  const tours = useTours(uid);
  const [play, setPlay] = useState<Play | null>(null);
  const [finished, setFinished] = useState(false);
  const [cantonStep, setCantonStep] = useState(() => getTourSettings().cantonStep);

  if (!play) return <Overview tours={tours} onPlay={startBatch} />;

  const tour = tours?.find(x => x.scope === play.scope);
  const { seen, total } = getProgress(play.scope, tour?.seen ?? []);
  const { canton } = parseScope(play.scope);
  return (
    <Game
      key={play.n}
      towns={play.towns}
      saved={[]}
      heading={`${t.tour} · ${t.tourStatus(formatNumber(seen), formatNumber(total), tour?.cycles ?? 0)}`}
      canton={canton}
      timeLimit={play.timeLimit}
      cantonStep={hasCantonStep({ cantonStep, canton })}
      sheetOpenAtStart={play.bySettings}
      settings={<>
        {!canton && <CantonStepPicker value={cantonStep} onChange={handleCantonStep} />}
        <HintsPicker value={play.hardHints ? 'hard' : 'easy'} modes={['easy', 'hard']} onChange={v => handleHardHints(v === 'hard')} />
      </>}
      onGuess={handleGuess}
      onNext={() => startBatch(play.scope, play.timeLimit)}
      doneActions={<>
        {finished && <p className="tour-done">{t.tourDone(total, formatNumber(total))}</p>}
        <button className="btn primary" onClick={() => startBatch(play.scope, play.timeLimit)}>{t.tourNext} <kbd>N</kbd></button>
        <button className="btn" onClick={() => setPlay(null)}>{t.yourTours}</button>
      </>}
    />
  );

  // a new batch, like practice after a settings change: a town mustn't switch modes halfway
  function handleCantonStep(v: boolean) {
    setCantonStep(v);
    localStorage.setItem(TOUR_KEY, JSON.stringify({ ...getTourSettings(), cantonStep: v }));
    startBatch(play!.scope, play!.timeLimit, true);
  }

  function handleHardHints(hardHints: boolean) {
    localStorage.setItem(TOUR_KEY, JSON.stringify({ ...getTourSettings(), hardHints }));
    startBatch(play!.scope, play!.timeLimit, true);
  }

  function handleGuess(g: Guess, idx: number) {
    const { scope, towns, timeLimit, hardHints } = play!;
    const setup = { hardHints, cantonStep: hasCantonStep({ cantonStep, canton }), timeLimit };
    return markSeen(uid, scope, toTownKey(towns[idx]), getScopePool(scope).map(toTownKey), setup, g).then(done => { if (done) setFinished(true); });
  }

  // unseen towns first; when none are left (e.g. after merging progress), the whole pool: the next guess completes the tour
  function startBatch(scope: string, timeLimit: number, bySettings = false) {
    const seenKeys = new Set(tours?.find(x => x.scope === scope)?.seen);
    const pool = getScopePool(scope);
    const unseen = pool.filter(town => !seenKeys.has(toTownKey(town)));
    const { hardHints } = getTourSettings();
    const towns = sample(unseen.length ? unseen : pool, BATCH).map(town => toSnap(town, hardHints));
    setFinished(false);
    setPlay(p => ({ n: (p?.n ?? 0) + 1, scope, timeLimit, towns, hardHints, bySettings }));
  }
}

// Running tours are read-only: changing their settings mid-tour would silently switch to another tour.
function Overview({ tours, onPlay }: { tours: TourData[] | null; onPlay: (scope: string, timeLimit: number) => void }) {
  const t = useT();
  useTitle(`${t.tour} · Hinterpfupfige`); // here, not in Tour: back from a batch, the game's title has to go
  // a canton page's link opens the picker with that canton, also for players who already have tours; before s, which strips it
  const [adding, setAdding] = useState(() => new URLSearchParams(location.search).has('canton'));
  const [s, setS] = useState(() => takeCantonFromUrl(TOUR_KEY, getTourSettings()));
  const scope = getSettingScope(s.minPop, s.canton);
  const running = tours?.find(x => x.scope === scope);
  return (
    <Page>
      <h2>{t.tour}</h2>
      <p className="lead">{t.tourIntro}</p>
      {!tours && <p className="worth">{t.loading}</p>}
      {!!tours?.length && (
        <section className="tours">
          <h3>{t.yourTours}</h3>
          {tours.map(tour => <TourCard key={tour.scope} tour={tour} onPlay={() => onPlay(tour.scope, tour.timeLimit)} />)}
        </section>
      )}
      {tours && (adding || !tours.length ? (
        <section className="form">
          <h3>{t.newTour}</h3>
          <div className="eyebrow">{t.whichTowns}</div>
          <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
          <div className="eyebrow">{t.timeLimit}</div>
          <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
          {running && <p className="worth">{t.tourRunning}</p>}
          <div className="actions">
            <button className="btn primary" onClick={() => onPlay(scope, running?.timeLimit ?? s.timeLimit)}>
              {running ? t.tourNext : t.tourStart}
            </button>
          </div>
        </section>
      ) : (
        <div className="actions"><button className="btn" onClick={() => setAdding(true)}>{t.newTour}</button></div>
      ))}
    </Page>
  );

  function handleSettings(v: TourSettings) {
    setS(v);
    localStorage.setItem(TOUR_KEY, JSON.stringify(v));
  }
}

function TourCard({ tour, onPlay }: { tour: TourData; onPlay: () => void }) {
  const t = useT();
  const { minPop } = parseScope(tour.scope);
  const { seen, total } = getProgress(tour.scope, tour.seen);
  return (
    <div className="mode tour-card">
      <b>{getTourName(tour.scope, t)}</b>
      <span>
        {minPop ? t.fromPop(formatNumber(minPop)) : t.allSizes}
        {' · '}{tour.timeLimit ? t.timePerTown(formatLimit(tour.timeLimit)) : t.unlimitedTime}
      </span>
      <i className="meter"><i style={{ width: `${seen / total * 100}%` }} /></i>
      <small>{t.tourStatus(formatNumber(seen), formatNumber(total), tour.cycles)}</small>
      <button className="btn primary" onClick={onPlay}>{t.tourNext}</button>
    </div>
  );
}
