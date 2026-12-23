import { useT } from '../i18n';
import { Segmented } from './Page';

export type HintsMode = 'easy' | 'hard' | 'off';

export function HintsPicker<M extends HintsMode>({ value, modes, onChange }: { value: M; modes: M[]; onChange: (v: M) => void }) {
  const t = useT();
  return <>
    <div className="eyebrow">{t.hints}</div>
    <Segmented label={t.hints} value={value} onChange={v => v !== value && onChange(v)}
      options={modes.map(m => ({ value: m, label: t.hintsModes[m] }))} />
    {value === 'hard' && <p className="worth">{t.hardHintsInfo}</p>}
  </>;
}
