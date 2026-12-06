import { useState } from 'react';
import { formatLimit } from '../geo';
import { useT } from '../i18n';
import { Segmented } from './Page';

const PRESETS = [30, 60, 120, 0]; // 0 = no limit
const CUSTOM = -1;
const MIN = 5, MAX = 3600;

// seconds per Gemeinde: presets, or any number via "custom"
export function TimeLimitPicker({ value, onChange }: { value: number; onChange: (s: number) => void }) {
  const t = useT();
  const [custom, setCustom] = useState(!PRESETS.includes(value));
  // a non-preset start value, so picking custom (and the practice restart it causes) keeps the field open
  const [draft, setDraft] = useState(String(PRESETS.includes(value) ? 45 : value));
  return (
    <>
      <Segmented label={t.timeLimit} value={custom ? CUSTOM : value} onChange={handlePick}
        options={[...PRESETS.map(v => ({ value: v, label: v ? formatLimit(v) : '∞' })), { value: CUSTOM, label: t.timeCustom }]} />
      {custom && (
        <label className="row custom-time">
          <input type="number" inputMode="numeric" min={MIN} max={MAX} value={draft} aria-label={t.timeLimit}
            onChange={e => setDraft(e.target.value)} onBlur={handleCommit}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          <span>s</span>
        </label>
      )}
    </>
  );

  function handlePick(v: number) {
    setCustom(v === CUSTOM);
    const s = v === CUSTOM ? clampSeconds(Number(draft)) : v;
    if (s !== value) onChange(s);
  }

  // clamped only on blur, so typing "15" doesn't jump to the minimum after the "1"
  function handleCommit() {
    const s = clampSeconds(Number(draft));
    setDraft(String(s));
    if (s !== value) onChange(s); // an unchanged blur must not restart a practice game
  }
}

const clampSeconds = (n: number) => Math.max(MIN, Math.min(MAX, Math.round(n) || 60));
