import { useEffect } from 'react';
import { Game } from '../components/Game';
import { Page } from '../components/Page';
import { RoundNotes } from '../components/RoundNotes';
import { getGuesses, getOpponent, isRoundDone, useDuel } from '../duel';
import { hasCantonStep } from '../geo';
import { useT } from '../i18n';
import { go, Link } from '../router';

// a finished round's summary again, from the duel page; only once you've played it yourself. town: zoomed in on it
export function ReviewRound({ id, uid, r, town }: { id: string; uid: string; r: number; town?: number }) {
  const t = useT();
  const { duel: d, error, loading } = useDuel(id, uid);
  const ok = !!d && isRoundDone(d, uid, r);
  useEffect(() => { if (!loading && d && !ok) go(`/d/${id}`, true); }, [loading, d, ok, id]);

  if (loading) return <Page><p className="notice">{t.loadingDuel}</p></Page>;
  if (!d) return <Page><p className="notice bad">{error === 'unavailable' ? t.duelUnavailable : error ?? t.duelNotFound}</p><Link to="/" className="btn">{t.home}</Link></Page>;
  if (!ok) return null;

  const o = getOpponent(d, uid);
  const oName = o ? d.names[o] : null;
  return (
    <Game
      towns={d.rounds[r].towns}
      backTo={`/d/${id}`}
      shownAtStart={town != null && town < d.rounds[r].towns.length ? town : undefined}
      saved={getGuesses(d, uid, r)}
      opponent={o && isRoundDone(d, o, r) ? { name: oName!, guesses: getGuesses(d, o, r) } : undefined}
      heading={t.roundOf(r + 1, d.settings.rounds, oName ?? '?')}
      canton={d.settings.canton}
      cantonStep={hasCantonStep(d.settings)}
      noHints={d.settings.noHints}
      notes={<RoundNotes d={d} uid={uid} r={r} canWrite />}
      doneActions={<Link to={`/d/${id}`} className="btn primary">{t.backToDuel}</Link>}
    />
  );
}
