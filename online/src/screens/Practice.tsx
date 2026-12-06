import { useRef, useState } from 'react';
import { Game } from '../components/Game';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { fitMinPop, getPool, toMinPop } from '../data';
import { sample, toSnap } from '../geo';
import { useT } from '../i18n';
import { Link, useTitle } from '../router';

const KEY = 'hp:practice';
const ROUND = 10;
type PracticeSettings = { minPop: number; canton: string; timeLimit: number };

export function Practice() {
  const t = useT();
  useTitle(`${t.practice} · Hinterpfupfige`);
  const [s, setS] = useState<PracticeSettings>(() => {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const canton = saved.canton ?? '';
    return { canton, timeLimit: saved.timeLimit ?? 60, minPop: fitMinPop(toMinPop(saved), canton) };
  });
  const restartTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s.minPop, s.canton) }));

  return (
    <Game
      key={game.n}
      towns={game.towns}
      saved={[]}
      heading={t.practiceHeading(ROUND)}
      canton={s.canton}
      timeLimit={s.timeLimit}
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
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v.minPop, v.canton) }));
  }
}

function pickTowns(minPop: number, canton: string) {
  return sample(getPool(minPop, canton), ROUND).map(toSnap);
}
