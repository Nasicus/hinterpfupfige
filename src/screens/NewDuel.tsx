import { useState } from 'react';
import { NameGate, Page, Segmented } from '../components/Page';
import { TimeLimitPicker } from '../components/TimeLimitPicker';
import { CantonStepPicker } from '../components/CantonStepPicker';
import { HintsPicker } from '../components/HintsPicker';
import { TownsPicker } from '../components/TownsPicker';
import { BASEMAPS, fitMinPop, getPool } from '../data';
import { createDuel, createRematch, DEFAULT_SETTINGS, getOpponent, useDuel, type Duel, type Settings } from '../duel';
import { getName } from '../firebase';
import { formatNumber } from '../geo';
import { useT } from '../i18n';
import { go, Link, useTitle } from '../router';

const LAST_KEY = 'hp:lastSettings';

// picked, not spread: an older browser's settings may carry fields duels no longer have, an older duel may lack some
function toSettings(raw: Partial<Settings>): Settings {
  const { rounds, perRound, minPop, canton, timeLimit, map, cantonStep, noHints, hardHints } = { ...DEFAULT_SETTINGS, ...raw };
  return {
    rounds, perRound, canton, timeLimit, minPop: fitMinPop(minPop, canton), map: BASEMAPS.some(b => b.id === map) ? map : '',
    cantonStep: cantonStep === true, noHints: noHints === true, hardHints: hardHints === true,
  };
}

export function Rematch({ id, uid }: { id: string; uid: string }) {
  const t = useT();
  const { duel: d, loading } = useDuel(id, uid);
  if (loading) return <Page><p className="notice">{t.loadingDuel}</p></Page>;
  if (!d?.players.includes(uid) || !getOpponent(d, uid)) {
    return <Page><p className="notice bad">{t.duelNotFound}</p><Link to="/" className="btn">{t.home}</Link></Page>;
  }
  return <NewDuel uid={uid} old={d} />;
}

// old: the duel to rematch, its settings to start from
export function NewDuel({ uid, old }: { uid: string; old?: Duel }) {
  const t = useT();
  const o = old && getOpponent(old, uid);
  const heading = o ? t.rematchAgainst(old.names[o]) : t.newDuel;
  useTitle(`${heading} · Hinterpfupfige`);
  const [s, setS] = useState(() => toSettings(old?.settings ?? JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}')));
  const [invitee, setInvitee] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = getPool(s.minPop, s.canton).length;
  const total = s.rounds * s.perRound;

  return (
    <Page>
      <NameGate>
        <h2>{heading}</h2>
        <div className="form">
          {!old && <>
            <label className="eyebrow" htmlFor="invitee">{t.inviteeLabel}</label>
            <input id="invitee" value={invitee} onChange={e => setInvitee(e.target.value)} maxLength={24} placeholder={t.inviteePlaceholder} />
          </>}
          <div className="eyebrow">{t.rounds}</div>
          <Segmented label={t.rounds} value={s.rounds} onChange={rounds => setS({ ...s, rounds })}
            options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => ({ value: v, label: v }))} />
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
          {!s.canton && <CantonStepPicker value={!!s.cantonStep} onChange={cantonStep => setS({ ...s, cantonStep })} />}
          <HintsPicker value={s.noHints ? 'off' : s.hardHints ? 'hard' : 'easy'} modes={['easy', 'hard', 'off']}
            onChange={v => setS({ ...s, noHints: v === 'off', hardHints: v === 'hard' })} />
          <div className="eyebrow">{t.map}</div>
          <Segmented label={t.map} value={s.map ?? ''} onChange={map => setS({ ...s, map })} columns={3}
            options={[{ value: '', label: t.anyMap }, ...BASEMAPS.map(b => ({ value: b.id, label: b.label }))]} />
          <p className="worth">{t.mapLockInfo}</p>
          <div className="actions">
            <button className="btn primary" onClick={handleCreate} disabled={busy}>{t.create}</button>
          </div>
          {!old && <p className="worth">{t.howTurnsWork}</p>}
          {error && <p className="notice bad">{t.createFailed(error)}</p>}
        </div>
      </NameGate>
    </Page>
  );

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      if (!old) localStorage.setItem(LAST_KEY, JSON.stringify(s));
      const id = old ? await createRematch(old, uid, getName(), s) : await createDuel(uid, getName(), s, invitee.trim());
      go(`/d/${id}/play`, true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
}
