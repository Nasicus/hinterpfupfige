import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, initializeAuth, inMemoryPersistence, linkWithCredential, linkWithPopup, onIdTokenChanged,
  signInAnonymously, signInWithCredential, signOut, type Auth, type AuthError, type OAuthCredential, type User,
} from 'firebase/auth';
import { collection, connectFirestoreEmulator, getDocsFromServer, getFirestore, limit, query, where, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// not a secret: every Firebase web app ships this, firestore.rules do the protecting
const CONFIG = {
  apiKey: 'AIzaSyB_e8KP5GIOLwhWrBPOOqyluDwqCCuHr7k',
  authDomain: 'hinterpfupfige.firebaseapp.com',
  projectId: 'hinterpfupfige',
  storageBucket: 'hinterpfupfige.firebasestorage.app',
  messagingSenderId: '21376172044',
  appId: '1:21376172044:web:07596c59300e5315b2ae29',
};
const app = initializeApp(CONFIG);

export const auth = getAuth(app);
export const db = getFirestore(app);
connectEmulators(auth, db);

function connectEmulators(a: Auth, d: Firestore) {
  if (!import.meta.env.VITE_EMULATORS) return;
  connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(d, '127.0.0.1', 8080);
}

const toAccount = (u: User | null) => ({ uid: u?.uid ?? null, email: u && !u.isAnonymous ? (u.email ?? u.providerData[0]?.email ?? '') : null });

// a guest (anonymous account, kept per browser) unless signed in with Google; email null = guest
export function useAuth() {
  const [account, setAccount] = useState(() => toAccount(auth.currentUser));
  const [error, setError] = useState<string | null>(null);
  // id-token changes also cover linking a guest to Google, which keeps the uid
  useEffect(() => onIdTokenChanged(auth, u => {
    setAccount(toAccount(u)); // null for a moment while signing out: no stale account on screen
    if (!u) signInAnonymously(auth).catch(e => setError(String(e.message ?? e)));
  }), []);
  // an account deleted elsewhere (adoptEmptyGoogleAccount) only notices on reload, which then signs it out
  useEffect(() => {
    const handleVisible = () => { if (document.visibilityState === 'visible') auth.currentUser?.reload().catch(() => {}); };
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, []);
  return { ...account, error };
}

// Attaches Google to the guest account: same uid, so every duel stays. If that Google account already has
// duels, returns its credential instead, for switchToGoogle after the player agreed.
export async function linkGoogle(): Promise<OAuthCredential | null> {
  const user = auth.currentUser!;
  try {
    await linkWithPopup(user, new GoogleAuthProvider());
    await user.getIdToken(true); // fires onIdTokenChanged: no longer a guest
    return null;
  } catch (e) {
    if ((e as AuthError).code !== 'auth/credential-already-in-use') throw e;
    const cred = GoogleAuthProvider.credentialFromError(e as AuthError);
    if (!cred || await adoptEmptyGoogleAccount(cred)) return null;
    return cred;
  }
}

// Signing in first on a device without duels ties Google to an empty account. Then the guest with the duels
// takes over: the empty account is deleted and Google is linked here. Checked in a second app instance, so the
// guest stays signed in meanwhile.
async function adoptEmptyGoogleAccount(cred: OAuthCredential) {
  const probeApp = initializeApp(CONFIG, `probe-${Date.now()}`);
  try {
    const probeAuth = initializeAuth(probeApp, { persistence: inMemoryPersistence });
    const probeDb = getFirestore(probeApp);
    connectEmulators(probeAuth, probeDb);
    const { user } = await signInWithCredential(probeAuth, cred);
    // from the server only: offline, a cached query answers "no duels" and we'd delete an account that has some
    const own = await getDocsFromServer(query(collection(probeDb, 'duels'), where('players', 'array-contains', user.uid), limit(1)));
    if (!own.empty) return false;
    await user.delete();
    await linkWithCredential(auth.currentUser!, cred);
    await auth.currentUser!.getIdToken(true);
    return true;
  } finally {
    await deleteApp(probeApp);
  }
}

// the guest account and its duels stay behind on this device
export const switchToGoogle = (cred: OAuthCredential) => signInWithCredential(auth, cred);

// back to a fresh guest; the Google account keeps its duels
export const signOutGoogle = () => signOut(auth);

const NAME_KEY = 'hp:name';
export const getName = () => globalThis.localStorage?.getItem(NAME_KEY) ?? ''; // also runs when prerendering, without a browser
export const setName = (n: string) => localStorage.setItem(NAME_KEY, n.trim());
