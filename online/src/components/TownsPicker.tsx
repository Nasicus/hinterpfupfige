import { CANTON_OPTIONS, LEVELS, getPool, type LevelId } from '../data';
import { formatNumber } from '../geo';
import { useT } from '../i18n';
import { Segmented } from './Page';

export function TownsPicker({ level, canton, onChange }: {
  level: LevelId; canton: string; onChange: (v: { level: LevelId; canton: string }) => void;
}) {
  const t = useT();
  return (
    <>
      <Segmented label={t.whichTowns} value={level} onChange={l => onChange({ level: l, canton })}
        options={LEVELS.map(l => ({ value: l.id, label: t.levels[l.id], sub: formatNumber(getPool(l.id, canton).length) }))} />
      <select aria-label={t.canton} value={canton} onChange={e => onChange({ level, canton: e.target.value })}>
        <option value="">{t.allOfSwitzerland}</option>
        {CANTON_OPTIONS.map(c => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
      </select>
    </>
  );
}
