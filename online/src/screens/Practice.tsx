import { useRef, useState } from 'react';
import { Game } from '../components/Game';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { fitMinPop, getPool, toMinPop } from '../data';
import { formatNumber, sample, toSnap, type Guess } from '../geo';
import { saveBest } from '../best';
import { getSettingScope } from '../tour';
import { useT } from '../i18n';
import { Link, useTitle } from '../router';

const KEY = 'hp:practice';
const ROUND = 10;
type PracticeSettings = { minPop: number; canton: string; timeLimit: number };

export function Practice({ uid }: { uid: string | null }) {
  const t = useT();
  useTitle(`${t.practice} · Hinterpfupfige`);
  const [s, setS] = useState<PracticeSettings>(() => {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const canton = saved.canton ?? '';
    return { canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(toMinPop(saved), canton) };
  });
  const restartTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // the scope a round started with counts for its best, whatever the settings say by its end
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s.minPop, s.canton), scope: getSettingScope(s.minPop, s.canton) }));
  const [record, setRecord] = useState<{ n: number; prev: number; total: number } | null>(null); // n: the round it's for

  return (
    <Game
      key={game.n}
      towns={game.towns}
      saved={[]}
      heading={t.practiceHeading(ROUND)}
      canton={s.canton}
      timeLimit={s.timeLimit}
      onDone={handleDone}
      summaryNote={record?.n === game.n && (record.total > record.prev
        ? <div className="best new">{t.bestNew(record.prev ? formatNumber(record.prev) : '')}</div>
        : <div className="best">{t.bestIs(formatNumber(record.prev))}</div>)}
      settings={<>
        <div className="eyebrow">{t.whichTowns}</div>
        <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
        <div className="eyebrow">{t.timeLimit}</div>
        <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
      </>}
      doneActions={<>
        <button className="btn primary" onClick={() => restart(s)}>{t.playAgain}</button>
        <Link to="/new" className="btn">{t.duelSomeone}</Link>
      </>}
    />
  );

  // a new game remounts the panel, slider included: restart only once the slider rests, not on every step of a drag
  function handleSettings(v: PracticeSettings) {
    setS(v);
    localStorage.setItem(KEY, JSON.stringify(v));
    clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => restart(v), 600);
  }

  function restart(v: PracticeSettings) {
    setRecord(null);
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v.minPop, v.canton), scope: getSettingScope(v.minPop, v.canton) }));
  }

  function handleDone(results: Guess[]) {
    if (!uid) return;
    const total = results.reduce((a, r) => a + r.pts, 0);
    const { n, scope } = game;
    saveBest(uid, scope, total).then(prev => setRecord({ n, prev, total }), () => {});
  }
}

function pickTowns(minPop: number, canton: string) {
  return sample(getPool(minPop, canton), ROUND).map(toSnap);
}
