import { CANTON_OPTIONS, LEVELS, getPool, type LevelId } from '../data';
import { formatNumber } from '../geo';
import { Segmented } from './Page';

export function TownsPicker({ level, canton, onChange }: {
  level: LevelId; canton: string; onChange: (v: { level: LevelId; canton: string }) => void;
}) {
  return (
    <>
      <Segmented label="Which towns" value={level} onChange={l => onChange({ level: l, canton })}
        options={LEVELS.map(l => ({ value: l.id, label: l.label, sub: formatNumber(getPool(l.id, canton).length) }))} />
      <select aria-label="Canton" value={canton} onChange={e => onChange({ level, canton: e.target.value })}>
        <option value="">All of Switzerland</option>
        {CANTON_OPTIONS.map(c => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
      </select>
    </>
  );
}
