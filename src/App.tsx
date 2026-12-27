import { lazy, Suspense, useEffect } from 'react';
import { finishGoogleRedirect } from './account';
import { getCantonRoute } from './cantons';
import { Page } from './components/Page';
import { useAuth } from './firebase';
import { getPathLang, useLang, useT } from './i18n';
import { syncPush } from './push';
import { usePath } from './router';
import { DuelView } from './screens/DuelView';
import { Home } from './screens/Home';
import { NewDuel, Rematch } from './screens/NewDuel';
import { CantonPage } from './screens/Canton';
import { Privacy } from './screens/Privacy';

// Leaflet and the game only load when someone plays
const PlayRound = lazy(() => import('./screens/PlayRound').then(m => ({ default: m.PlayRound })));
const ReviewRound = lazy(() => import('./screens/ReviewRound').then(m => ({ default: m.ReviewRound })));
const Practice = lazy(() => import('./screens/Practice').then(m => ({ default: m.Practice })));
const Misses = lazy(() => import('./screens/Misses').then(m => ({ default: m.Misses })));
const DuelMisses = lazy(() => import('./screens/Misses').then(m => ({ default: m.DuelMisses })));
const Tour = lazy(() => import('./screens/Tour').then(m => ({ default: m.Tour })));
const Daily = lazy(() => import('./screens/Daily').then(m => ({ default: m.Daily })));

export function App() {
  const t = useT();
  const path = usePath();
  const { uid, error } = useAuth();
  const lang = useLang();
  useEffect(() => { finishGoogleRedirect().catch(e => console.error(e)); }, []);
  useEffect(() => { if (uid) syncPush(uid, lang).catch(e => console.error(e)); }, [uid, lang]);
  const loading = <Page><p className="notice">{t.loading}</p></Page>;

  // the start page doesn't wait for sign-in: it's what search engines and first-time visitors see
  if (path === '/' || getPathLang(path)) return <Home uid={uid} />;
  const canton = getCantonRoute(path);
  if (canton) return <CantonPage route={canton} />;
  if (path === '/privacy') return <Privacy />;
  if (path === '/practice') return <Suspense fallback={loading}><Practice uid={uid} /></Suspense>;
  if (error) return <Page><p className="notice bad">{t.signInFailed(error)}</p></Page>;
  if (!uid) return loading;

  const play = path.match(/^\/d\/([\w-]+)\/play\/?$/);
  if (play) return <Suspense fallback={loading}><PlayRound key={play[1]} id={play[1]} uid={uid} /></Suspense>;
  const review = path.match(/^\/d\/([\w-]+)\/r\/([1-9]\d?)(?:\/([1-9]\d?))?\/?$/);
  if (review) {
    return <Suspense fallback={loading}>
      <ReviewRound key={path} id={review[1]} uid={uid} r={Number(review[2]) - 1} town={review[3] ? Number(review[3]) - 1 : undefined} />
    </Suspense>;
  }
  const misses = path.match(/^\/d\/([\w-]+)\/misses\/?$/);
  if (misses) return <Suspense fallback={loading}><DuelMisses key={misses[1]} id={misses[1]} uid={uid} /></Suspense>;
  const rematch = path.match(/^\/d\/([\w-]+)\/rematch\/?$/);
  if (rematch) return <Rematch key={rematch[1]} id={rematch[1]} uid={uid} />;
  const duel = path.match(/^\/d\/([\w-]+)\/?$/);
  if (duel) return <DuelView key={duel[1]} id={duel[1]} uid={uid} />;
  if (path === '/new') return <NewDuel uid={uid} />;
  if (path === '/misses') return <Suspense fallback={loading}><Misses uid={uid} /></Suspense>;
  if (path === '/tour') return <Suspense fallback={loading}><Tour uid={uid} /></Suspense>;
  if (path === '/daily') return <Suspense fallback={loading}><Daily uid={uid} /></Suspense>;
  return <Home uid={uid} />;
}
