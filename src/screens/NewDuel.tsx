import { useState } from 'react';
import { NameGate, Page, Segmented } from '../components/Page';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { TownsPicker } from '../components/TownsPicker';
import { fitMinPop, getPool } from '../data';
import { createDuel, DEFAULT_SETTINGS, type Settings } from '../duel';
import { getName } from '../firebase';
import { formatNumber } from '../geo';
import { useT } from '../i18n';
import { go, useTitle } from '../router';

const LAST_KEY = 'hp:lastSettings';

export function NewDuel({ uid }: { uid: string }) {
  const t = useT();
  useTitle(`${t.newDuel} · Hinterpfupfige`);
  const [s, setS] = useState<Settings>(() => {
    // picked, not spread: an older browser's settings may carry fields duels no longer have
    const { rounds, perRound, minPop, canton, timeLimit } = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') };
    return { rounds, perRound, canton, timeLimit, minPop: fitMinPop(minPop, canton) };
  });
  const [invitee, setInvitee] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = getPool(s.minPop, s.canton).length;
  const total = s.rounds * s.perRound;

  return (
    <Page>
      <NameGate>
        <h2>{t.newDuel}</h2>
        <div className="form">
          <label className="eyebrow" htmlFor="invitee">{t.inviteeLabel}</label>
          <input id="invitee" value={invitee} onChange={e => setInvitee(e.target.value)} maxLength={24} placeholder={t.inviteePlaceholder} />
          <div className="eyebrow">{t.rounds}</div>
          <Segmented label={t.rounds} value={s.rounds} onChange={rounds => setS({ ...s, rounds })}
            options={[1, 2, 3, 4, 5, 6].map(v => ({ value: v, label: v }))} />
          <div className="eyebrow">{t.perRound}</div>
          <Segmented label={t.perRound} value={s.perRound} onChange={perRound => setS({ ...s, perRound })}
            options={[1, 3, 5, 10].map(v => ({ value: v, label: v }))} />
          <div className="eyebrow">{t.timeLimit}</div>
          <TimeLimitPicker value={s.timeLimit} onChange={timeLimit => setS({ ...s, timeLimit })} />
          <div className="eyebrow">{t.whichTowns}</div>
          <TownsPicker minPop={s.minPop} canton={s.canton} onChange={v => setS({ ...s, ...v })} />
          <p className="worth">
            {t.poolInfo(total, formatNumber(n))}
            {n < total && t.poolTooSmall}
          </p>
          <div className="actions">
            <button className="btn primary" onClick={handleCreate} disabled={busy}>{t.create}</button>
          </div>
          <p className="worth">{t.howTurnsWork}</p>
          {error && <p className="notice bad">{t.createFailed(error)}</p>}
        </div>
      </NameGate>
    </Page>
  );

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(s));
      const id = await createDuel(uid, getName(), s, { invitee: invitee.trim() });
      go(`/d/${id}/play`, true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
}
