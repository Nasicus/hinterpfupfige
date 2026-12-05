import { useState } from 'react';
import { NameGate, Page, Segmented } from '../components/Page';
import { TownsPicker } from '../components/TownsPicker';
import { getPool } from '../data';
import { createDuel, DEFAULT_SETTINGS, type Settings } from '../duel';
import { getName } from '../firebase';
import { formatNumber } from '../geo';
import { go } from '../router';

const LAST_KEY = 'hp:lastSettings';

export function NewDuel({ uid }: { uid: string }) {
  const [s, setS] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = getPool(s.level, s.canton).length;
  const total = s.rounds * s.perRound;

  return (
    <Page>
      <NameGate>
        <h2>New duel</h2>
        <div className="form">
          <div className="eyebrow">Rounds</div>
          <Segmented label="Rounds" value={s.rounds} onChange={rounds => setS({ ...s, rounds })}
            options={[1, 2, 3, 4, 5, 6].map(v => ({ value: v, label: v }))} />
          <div className="eyebrow">Gemeinden per round</div>
          <Segmented label="Gemeinden per round" value={s.perRound} onChange={perRound => setS({ ...s, perRound })}
            options={[1, 3, 5, 10].map(v => ({ value: v, label: v }))} />
          <div className="eyebrow">Which towns</div>
          <TownsPicker level={s.level} canton={s.canton} onChange={v => setS({ ...s, ...v })} />
          <p className="worth">
            <b>{total}</b> Gemeinden per player, picked from {formatNumber(n)}.
            {n < total && ' Not enough for all rounds, some will repeat.'}
          </p>
          <div className="actions">
            <button className="btn primary" onClick={handleCreate} disabled={busy}>Create and play round 1</button>
          </div>
          <p className="worth">You play the first round, then send the link. Rounds alternate: whoever's turn it is plays the open round and starts the next one.</p>
          {error && <p className="notice bad">{error}</p>}
        </div>
      </NameGate>
    </Page>
  );

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(s));
      const id = await createDuel(uid, getName(), s);
      go(`/d/${id}/play`, true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
}
