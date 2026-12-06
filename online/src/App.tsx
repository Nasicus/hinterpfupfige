import { lazy, Suspense } from 'react';
import { Page } from './components/Page';
import { useAuth } from './firebase';
import { getPathLang, useT } from './i18n';
import { usePath } from './router';
import { DuelView } from './screens/DuelView';
import { Home } from './screens/Home';
import { NewDuel } from './screens/NewDuel';

// Leaflet and the game only load when someone plays
const PlayRound = lazy(() => import('./screens/PlayRound').then(m => ({ default: m.PlayRound })));
const Practice = lazy(() => import('./screens/Practice').then(m => ({ default: m.Practice })));
const Tour = lazy(() => import('./screens/Tour').then(m => ({ default: m.Tour })));

export function App() {
  const t = useT();
  const path = usePath();
  const { uid, email, error } = useAuth();
  const loading = <Page><p className="notice">{t.loading}</p></Page>;

  // the start page doesn't wait for sign-in: it's what search engines and first-time visitors see
  if (path === '/' || getPathLang(path)) return <Home uid={uid} email={email} />;
  if (path === '/practice') return <Suspense fallback={loading}><Practice uid={uid} /></Suspense>;
  if (error) return <Page><p className="notice bad">{t.signInFailed(error)}</p></Page>;
  if (!uid) return loading;

  const play = path.match(/^\/d\/([\w-]+)\/play\/?$/);
  if (play) return <Suspense fallback={loading}><PlayRound key={play[1]} id={play[1]} uid={uid} /></Suspense>;
  const duel = path.match(/^\/d\/([\w-]+)\/?$/);
  if (duel) return <DuelView key={duel[1]} id={duel[1]} uid={uid} email={email} />;
  if (path === '/new') return <NewDuel uid={uid} />;
  if (path === '/tour') return <Suspense fallback={loading}><Tour uid={uid} /></Suspense>;
  return <Home uid={uid} email={email} />;
}
