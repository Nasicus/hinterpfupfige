import { useEffect, useRef, useState } from 'react';
import { Game } from '../components/Game';
import { Page } from '../components/Page';
import { ShareButton } from '../components/ShareButton';
import { getGuesses, getNextAction, getOpponent, isRoundDone, saveGuess, startRound, useDuel } from '../duel';
import { go, Link } from '../router';

export function PlayRound({ id, uid }: { id: string; uid: string }) {
  const { duel: d, error, loading } = useDuel(id);
  // the round on screen; stays put after its last guess, when the duel has already moved on
  const [r, setR] = useState<number | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const starting = useRef(false);
  const action = d ? getNextAction(d, uid) : null;

  // only a fresh duel starts its round here; later rounds start from a button, not from a reload or browser back
  useEffect(() => {
    if (!d || r !== null) return;
    if (action?.kind === 'play') { setR(action.r); return; }
    if (action?.kind !== 'start' || action.r > 0) { go(`/d/${id}`, true); return; }
    if (starting.current) return;
    starting.current = true;
    startRound(id, uid, 0)
      .catch(e => setStartError((e as Error).message))
      .finally(() => { starting.current = false; });
  }, [d, r, action?.kind, action?.r, id, uid]);

  if (loading) return <Page><p className="notice">Loading duel…</p></Page>;
  if (!d) return <Page><p className="notice bad">{error}</p><Link to="/" className="btn">Home</Link></Page>;
  if (startError) return <Page><p className="notice bad">Couldn't start the round: {startError}</p><Link to={`/d/${id}`} className="btn">Back to duel</Link></Page>;
  if (r === null || r >= d.rounds.length) return <Page><p className="notice">Picking Gemeinden…</p></Page>;

  const o = getOpponent(d, uid);
  const oName = o ? d.names[o] : null;
  const after = getNextAction(d, uid);

  return (
    <Game
      key={r}
      towns={d.rounds[r].towns}
      saved={getGuesses(d, uid, r)}
      onGuess={(g, idx) => saveGuess(id, uid, r, idx, g)}
      opponent={o && isRoundDone(d, o, r) ? { name: oName!, guesses: getGuesses(d, o, r) } : undefined}
      heading={`Round ${r + 1} of ${d.settings.rounds} · vs ${oName ?? '?'}`}
      canton={d.settings.canton}
      doneActions={<>
        {after?.kind === 'start'
          ? <button className="btn primary" onClick={() => handleStart(after.r)}>Start round {after.r + 1}</button>
          : <Link to={`/d/${id}`} className={'btn' + (d.status === 'open' ? '' : ' primary')}>Back to duel</Link>}
        {d.status === 'open' && <ShareButton id={id} primary />}
      </>}
    />
  );

  async function handleStart(next: number) {
    try {
      await startRound(id, uid, next);
      setR(next);
    } catch (e) {
      setStartError((e as Error).message);
    }
  }
}
