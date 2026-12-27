import { useEffect, useState } from 'react';
import { Page } from '../components/Page';
import { useDuel } from '../duel';
import { useT } from '../i18n';
import { ensurePile, getDuelTownKeys, useMisses } from '../misses';
import { db } from '../firebase';
import { Link } from '../router';
import { toTownKey } from '../tour';
import { Practice } from './Practice';

// practice with only the Gemeinden missed before. only: town keys to narrow them down to
export function Misses({ uid, only }: { uid: string; only?: Set<string> }) {
  const t = useT();
  const pile = useMisses(uid);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false); // the round that empties the pile still shows its summary
  const misses = pile?.filter(town => !only || only.has(toTownKey(town)));
  const canStart = !!misses?.length;
  useEffect(() => { ensurePile(db, uid).catch(e => setError((e as Error).message)); }, [uid]);
  useEffect(() => { if (canStart) setStarted(true); }, [canStart]);

  if (misses && (started || canStart)) return <Practice uid={uid} misses={misses} />;
  if (error) return <Page><p className="notice bad">{t.startFailed(error)}</p></Page>;
  if (!misses) return <Page><p className="notice">{t.loading}</p></Page>;
  return (
    <Page>
      <h2>{t.misses}</h2>
      <p className="lead">{t.missesNone}</p>
      <div className="actions"><Link to="/practice" className="btn primary">{t.practice}</Link></div>
    </Page>
  );
}

export function DuelMisses({ id, uid }: { id: string; uid: string }) {
  const t = useT();
  const { duel, loading } = useDuel(id, uid);
  if (loading) return <Page><p className="notice">{t.loadingDuel}</p></Page>;
  return <Misses uid={uid} only={duel ? getDuelTownKeys(duel, uid) : new Set()} />;
}
