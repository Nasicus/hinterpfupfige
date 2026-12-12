import { CANTON_BONUS } from '../geo';
import { useT } from '../i18n';
import { Segmented } from './Page';

export function CantonStepPicker({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const t = useT();
  return <>
    <div className="eyebrow">{t.cantonStep}</div>
    <Segmented label={t.cantonStep} value={value ? 'on' : 'off'} onChange={v => (v === 'on') !== value && onChange(v === 'on')}
      options={[{ value: 'off', label: t.off }, { value: 'on', label: t.on }]} />
    <p className="worth">{t.cantonStepInfo(CANTON_BONUS)}</p>
  </>;
}
