import { useEffect, useRef, useState } from 'react';
import { Game } from '../components/Game';
import { Page } from '../components/Page';
import { RoundNotes } from '../components/RoundNotes';
import { ShareButton } from '../components/ShareButton';
import { abandonDuel, getGuesses, getNextAction, getOpponent, isRoundDone, saveGuess, startRound, useDuel } from '../duel';
import { hasCantonStep } from '../geo';
import { useT } from '../i18n';
import { go, Link } from '../router';

export function PlayRound({ id, uid }: { id: string; uid: string }) {
  const t = useT();
  const { duel: d, error, loading } = useDuel(id, uid);
  // the round on screen; stays put after its last guess, when the duel has already moved on
  const [r, setR] = useState<number | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const starting = useRef(false);
  const action = d ? getNextAction(d, uid) : null;

  // only a fresh duel starts its round here; later rounds start from a button, not from a reload or browser back
  useEffect(() => {
    if (d?.abandonedBy) { go(`/d/${id}`, true); return; } // also mid-round: its guesses wouldn't count any more
    if (!d || r !== null) return;
    if (action?.kind === 'play') { setR(action.r); return; }
    if (action?.kind !== 'start' || action.r > 0) { go(`/d/${id}`, true); return; }
    if (starting.current) return;
    starting.current = true;
    startRound(id, uid, 0)
      .catch(e => setStartError((e as Error).message))
      .finally(() => { starting.current = false; });
  }, [d, r, action?.kind, action?.r, id, uid]);

  if (loading) return <Page><p className="notice">{t.loadingDuel}</p></Page>;
  if (!d) return <Page><p className="notice bad">{error === 'unavailable' ? t.duelUnavailable : error ?? t.duelNotFound}</p><Link to="/" className="btn">{t.home}</Link></Page>;
  if (startError) return <Page><p className="notice bad">{t.startFailed(startError)}</p><Link to={`/d/${id}`} className="btn">{t.backToDuel}</Link></Page>;
  if (r === null || r >= d.rounds.length) return <Page><p className="notice">{t.pickingTowns}</p></Page>;

  const o = getOpponent(d, uid);
  const oName = o ? d.names[o] : null;
  const after = getNextAction(d, uid);

  return (
    <Game
      key={r}
      towns={d.rounds[r].towns}
      backTo={`/d/${id}`}
      saved={getGuesses(d, uid, r)}
      onGuess={(g, idx) => saveGuess(id, uid, r, idx, g)}
      opponent={o && isRoundDone(d, o, r) ? { name: oName!, guesses: getGuesses(d, o, r) } : undefined}
      heading={t.roundOf(r + 1, d.settings.rounds, oName ?? '?')}
      canton={d.settings.canton}
      timeLimit={d.settings.timeLimit}
      timerKey={`${id}:${r}`}
      fairPlay
      lockedBase={d.settings.map || undefined}
      cantonStep={hasCantonStep(d.settings)}
      noHints={d.settings.noHints}
      notes={<RoundNotes d={d} uid={uid} r={r} canWrite />}
      // an open duel ends from its page, by deleting the invite; an abandoned one leaves this page by itself
      lockFailActions={d.status === 'active'
        ? <button className="btn" onClick={() => abandonDuel(id, uid).catch(() => {})}>{t.abandonDuel}</button>
        : <Link to={`/d/${id}`} className="btn">{t.backToDuel}</Link>}
      doneActions={<>
        {after?.kind === 'start'
          ? <button className="btn primary" onClick={() => handleStart(after.r)}>{t.startRound(after.r + 1)}</button>
          : <Link to={`/d/${id}`} className={'btn' + (d.status === 'open' ? '' : ' primary')}>{t.backToDuel}</Link>}
        {d.status === 'open' && <ShareButton d={d} primary />}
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
