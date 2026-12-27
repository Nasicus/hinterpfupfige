import { useRef, useState } from 'react';
import { CantonStepPicker } from '../components/CantonStepPicker';
import { Game } from '../components/Game';
import { HintsPicker } from '../components/HintsPicker';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { takeCantonFromUrl } from '../cantons';
import { Segmented } from '../components/Page';
import { getPool, type Town } from '../data';
import { formatNumber, hasCantonStep, sample, toSnap, type Guess } from '../geo';
import { getBestScope, getPracticeSettings, PRACTICE_KEY, saveBest, type PracticeSettings } from '../best';
import { useT } from '../i18n';
import { useMisses } from '../misses';
import { go, Link, useTitle } from '../router';

const ROUND = 10;

// misses: only these, all of the canton and size settings aside (Misses.tsx); shrinks as they're found
export function Practice({ uid, misses }: { uid: string | null; misses?: Town[] }) {
  const t = useT();
  useTitle(`${misses ? t.misses : t.practice} · Hinterpfupfige`);
  const pileSize = useMisses(uid)?.length;
  const [s, setS] = useState(() => takeCantonFromUrl(PRACTICE_KEY, getPracticeSettings()));
  const restartTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // the scope a round started with counts for its best, whatever the settings say by its end; its time limit holds until the debounced restart
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s, misses), scope: getBestScope(s), timeLimit: s.timeLimit, cantonStep: hasStep(s), bySettings: false }));
  const [record, setRecord] = useState<{ n: number; prev: number; total: number } | null>(null); // n: the round it's for
  const canton = misses ? '' : s.canton;

  return (
    <Game
      key={game.n}
      towns={game.towns}
      saved={[]}
      sheetOpenAtStart={game.bySettings}
      heading={misses ? t.missesHeading(formatNumber(misses.length)) : t.practiceHeading(ROUND)}
      canton={canton}
      timeLimit={game.timeLimit}
      cantonStep={game.cantonStep}
      onDone={handleDone}
      summaryNote={misses ? renderMissesLeft(misses.length) : renderRecord()}
      settings={<>
        <div className="eyebrow">{t.whichTowns}</div>
        <Segmented label={t.whichTowns} value={misses ? 'misses' : 'random'} onChange={handlePool}
          options={[{ value: 'random', label: t.randomTowns }, { value: 'misses', label: pileSize ? `${t.misses} (${formatNumber(pileSize)})` : t.misses }]} />
        {misses ? <p className="worth">{t.missesInfo}</p>
          : <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />}
        <div className="eyebrow">{t.timeLimit}</div>
        <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
        {!canton && <CantonStepPicker value={s.cantonStep} onChange={cantonStep => handleSettings({ ...s, cantonStep })} />}
        <HintsPicker value={s.hardHints ? 'hard' : 'easy'} modes={['easy', 'hard']} onChange={v => handleSettings({ ...s, hardHints: v === 'hard' })} />
      </>}
      onNext={misses?.length === 0 ? undefined : () => restart(s)}
      doneActions={<>
        {misses?.length === 0
          ? <Link to="/practice" className="btn primary">{t.practice}</Link>
          : <button className="btn primary" onClick={() => restart(s)}>{misses ? t.missesNext : t.playAgain} <kbd>N</kbd></button>}
        <Link to="/new" className="btn">{t.duelSomeone}</Link>
      </>}
    />
  );

  function renderMissesLeft(n: number) {
    return n ? <div className="best">{t.missesLeft(formatNumber(n))}</div> : <div className="best new">{t.missesDone}</div>;
  }

  function renderRecord() {
    return record?.n === game.n && (record.total > record.prev
      ? <div className="best new">{t.bestNew(record.prev ? formatNumber(record.prev) : '')}</div>
      : <div className="best">{t.bestIs(formatNumber(record.prev))}</div>);
  }

  function handlePool(v: 'random' | 'misses') {
    if ((v === 'misses') !== !!misses) go(v === 'misses' ? '/misses' : '/practice');
  }

  function hasStep(v: PracticeSettings) {
    return hasCantonStep(misses ? { ...v, canton: '' } : v);
  }

  // a new game remounts the panel, slider included: restart only once the slider rests, not on every step of a drag
  function handleSettings(v: PracticeSettings) {
    setS(v);
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(v));
    clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => restart(v, true), 600);
  }

  function restart(v: PracticeSettings, bySettings = false) {
    if (misses?.length === 0) return;
    setRecord(null);
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v, misses), scope: getBestScope(v), timeLimit: v.timeLimit, cantonStep: hasStep(v), bySettings }));
  }

  function handleDone(results: Guess[]) {
    if (!uid || misses) return;
    const total = results.reduce((a, r) => a + r.pts, 0);
    const { n, scope } = game;
    saveBest(uid, scope, total).then(prev => setRecord({ n, prev, total }), () => {});
  }
}

function pickTowns({ minPop, canton, hardHints }: PracticeSettings, misses?: Town[]) {
  return sample(misses ?? getPool(minPop, canton), ROUND).map(town => toSnap(town, hardHints));
}
