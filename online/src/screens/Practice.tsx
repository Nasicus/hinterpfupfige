import { useState } from 'react';
import { Game } from '../components/Game';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { getPool, isLevel, type LevelId } from '../data';
import { sample, toSnap } from '../geo';
import { useT } from '../i18n';
import { Link, useTitle } from '../router';

const KEY = 'hp:practice';
const ROUND = 10;
type PracticeSettings = { level: LevelId; canton: string; timeLimit: number };

export function Practice() {
  const t = useT();
  useTitle(`${t.practice} · Hinterpfupfige`);
  const [s, setS] = useState<PracticeSettings>(() => {
    const saved = { level: 'towns', canton: '', timeLimit: 60, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    return isLevel(saved.level) ? saved : { ...saved, level: 'towns' };
  });
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s.level, s.canton) }));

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
        <TownsPicker level={s.level} canton={s.canton} onChange={v => handleSettings({ ...s, ...v })} />
        <div className="eyebrow">{t.timeLimit}</div>
        <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => handleSettings({ ...s, timeLimit })} />
      </>}
      doneActions={<>
        <button className="btn primary" onClick={() => restart(s)}>{t.playAgain}</button>
        <Link to="/new" className="btn">{t.duelSomeone}</Link>
      </>}
    />
  );

  function handleSettings(v: PracticeSettings) {
    setS(v);
    localStorage.setItem(KEY, JSON.stringify(v));
    restart(v);
  }

  function restart(v: PracticeSettings) {
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v.level, v.canton) }));
  }
}

function pickTowns(level: LevelId, canton: string) {
  return sample(getPool(level, canton), ROUND).map(toSnap);
}
