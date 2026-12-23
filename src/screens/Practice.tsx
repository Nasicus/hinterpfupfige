import { useRef, useState } from 'react';
import { CantonStepPicker } from '../components/CantonStepPicker';
import { Game } from '../components/Game';
import { HintsPicker } from '../components/HintsPicker';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { takeCantonFromUrl } from '../cantons';
import { getPool } from '../data';
import { formatNumber, hasCantonStep, sample, toSnap, type Guess } from '../geo';
import { getBestScope, getPracticeSettings, PRACTICE_KEY, saveBest, type PracticeSettings } from '../best';
import { useT } from '../i18n';
import { Link, useTitle } from '../router';

const ROUND = 10;

export function Practice({ uid }: { uid: string | null }) {
  const t = useT();
  useTitle(`${t.practice} · Hinterpfupfige`);
  const [s, setS] = useState(() => takeCantonFromUrl(PRACTICE_KEY, getPracticeSettings()));
  const restartTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // the scope a round started with counts for its best, whatever the settings say by its end; its time limit holds until the debounced restart
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s), scope: getBestScope(s), timeLimit: s.timeLimit, cantonStep: hasCantonStep(s), bySettings: false }));
  const [record, setRecord] = useState<{ n: number; prev: number; total: number } | null>(null); // n: the round it's for

  return (
    <Game
      key={game.n}
      towns={game.towns}
      saved={[]}
      sheetOpenAtStart={game.bySettings}
      heading={t.practiceHeading(ROUND)}
      canton={s.canton}
      timeLimit={game.timeLimit}
      cantonStep={game.cantonStep}
      onDone={handleDone}
      summaryNote={record?.n === game.n && (record.total > record.prev
        ? <div className="best new">{t.bestNew(record.prev ? formatNumber(record.prev) : '')}</div>
        : <div className="best">{t.bestIs(formatNumber(record.prev))}</div>)}
      settings={<>
        <div className="eyebrow">{t.whichTowns}</div>
        <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
        <div className="eyebrow">{t.timeLimit}</div>
        <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
        {!s.canton && <CantonStepPicker value={s.cantonStep} onChange={cantonStep => handleSettings({ ...s, cantonStep })} />}
        <HintsPicker value={s.hardHints ? 'hard' : 'easy'} modes={['easy', 'hard']} onChange={v => handleSettings({ ...s, hardHints: v === 'hard' })} />
      </>}
      onNext={() => restart(s)}
      doneActions={<>
        <button className="btn primary" onClick={() => restart(s)}>{t.playAgain} <kbd>N</kbd></button>
        <Link to="/new" className="btn">{t.duelSomeone}</Link>
      </>}
    />
  );

  // a new game remounts the panel, slider included: restart only once the slider rests, not on every step of a drag
  function handleSettings(v: PracticeSettings) {
    setS(v);
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(v));
    clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => restart(v, true), 600);
  }

  function restart(v: PracticeSettings, bySettings = false) {
    setRecord(null);
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v), scope: getBestScope(v), timeLimit: v.timeLimit, cantonStep: hasCantonStep(v), bySettings }));
  }

  function handleDone(results: Guess[]) {
    if (!uid) return;
    const total = results.reduce((a, r) => a + r.pts, 0);
    const { n, scope } = game;
    saveBest(uid, scope, total).then(prev => setRecord({ n, prev, total }), () => {});
  }
}

function pickTowns({ minPop, canton, hardHints }: PracticeSettings) {
  return sample(getPool(minPop, canton), ROUND).map(town => toSnap(town, hardHints));
}
