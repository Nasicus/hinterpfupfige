import { CANTON_OPTIONS, fitMinPop, getPool, LEVEL_MIN_POP, POP_STEPS, type LevelId } from '../data';
import { formatNumber } from '../geo';
import { useT } from '../i18n';

const LAST = POP_STEPS.length - 1;

// a size slider (minimum inhabitants) with the old levels as quick picks, plus the canton
export function TownsPicker({ minPop, canton, onChange }: {
  minPop: number; canton: string; onChange: (v: { minPop: number; canton: string }) => void;
}) {
  const t = useT();
  const count = getPool(minPop, canton).length;
  const size = minPop ? t.fromPop(formatNumber(minPop)) : t.allSizes;
  return (
    <>
      <div className="size">
        <p className="size-readout"><b>{size}</b> · {t.townCount(count, formatNumber(count))}</p>
        <input type="range" min={0} max={LAST} step={1} value={Math.max(0, POP_STEPS.indexOf(minPop))}
          aria-label={t.whichTowns} aria-valuetext={size} onChange={e => handleChange(POP_STEPS[Number(e.target.value)], canton)} />
        <div className="size-ticks">
          {(Object.keys(LEVEL_MIN_POP) as LevelId[]).map(l => (
            // offset by half the thumb, so a mark sits under the thumb's centre at that step
            <button key={l} type="button" aria-pressed={minPop === LEVEL_MIN_POP[l]} onClick={() => handleChange(LEVEL_MIN_POP[l], canton)}
              style={{ left: `calc(8px + ${POP_STEPS.indexOf(LEVEL_MIN_POP[l]) / LAST} * (100% - 16px))` }}>{t.levels[l]}</button>
          ))}
        </div>
      </div>
      <select aria-label={t.canton} value={canton} onChange={e => handleChange(minPop, e.target.value)}>
        <option value="">{t.allOfSwitzerland}</option>
        {CANTON_OPTIONS.map(c => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
      </select>
    </>
  );

  function handleChange(m: number, c: string) {
    onChange({ minPop: fitMinPop(m, c), canton: c });
  }
}
