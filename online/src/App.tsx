import { Page } from './components/Page';
import { useUid } from './firebase';
import { useT } from './i18n';
import { usePath } from './router';
import { DuelView } from './screens/DuelView';
import { Home } from './screens/Home';
import { NewDuel } from './screens/NewDuel';
import { PlayRound } from './screens/PlayRound';
import { Practice } from './screens/Practice';

export function App() {
  const t = useT();
  const path = usePath();
  const { uid, error } = useUid();

  if (error) return <Page><p className="notice bad">{t.signInFailed(error)}</p></Page>;
  if (!uid) return <Page><p className="notice">{t.loading}</p></Page>;

  const play = path.match(/^\/d\/([\w-]+)\/play\/?$/);
  if (play) return <PlayRound key={play[1]} id={play[1]} uid={uid} />;
  const duel = path.match(/^\/d\/([\w-]+)\/?$/);
  if (duel) return <DuelView key={duel[1]} id={duel[1]} uid={uid} />;
  if (path === '/new') return <NewDuel uid={uid} />;
  if (path === '/practice') return <Practice />;
  return <Home uid={uid} />;
}
