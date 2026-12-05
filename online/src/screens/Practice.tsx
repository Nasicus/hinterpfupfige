import { useState } from 'react';
import { Game } from '../components/Game';
import { TownsPicker } from '../components/TownsPicker';
import { getPool, type LevelId } from '../data';
import { sample, toSnap } from '../geo';
import { useT } from '../i18n';
import { Link, useTitle } from '../router';

const KEY = 'hp:practice';
const ROUND = 10;

export function Practice() {
  const t = useT();
  useTitle(`${t.practice} · Hinterpfupfige`);
  const [s, setS] = useState<{ level: LevelId; canton: string }>(() => ({ level: 'towns', canton: '', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }));
  const [game, setGame] = useState(() => ({ n: 0, towns: pickTowns(s.level, s.canton) }));

  return (
    <Game
      key={game.n}
      towns={game.towns}
      saved={[]}
      heading={t.practiceHeading(ROUND)}
      canton={s.canton}
      settings={<>
        <div className="eyebrow">{t.whichTowns}</div>
        <TownsPicker level={s.level} canton={s.canton} onChange={handleSettings} />
      </>}
      doneActions={<>
        <button className="btn primary" onClick={() => restart(s)}>{t.playAgain}</button>
        <Link to="/new" className="btn">{t.duelSomeone}</Link>
      </>}
    />
  );

  function handleSettings(v: { level: LevelId; canton: string }) {
    setS(v);
    localStorage.setItem(KEY, JSON.stringify(v));
    restart(v);
  }

  function restart(v: { level: LevelId; canton: string }) {
    setGame(g => ({ n: g.n + 1, towns: pickTowns(v.level, v.canton) }));
  }
}

function pickTowns(level: LevelId, canton: string) {
  return sample(getPool(level, canton), ROUND).map(toSnap);
}
