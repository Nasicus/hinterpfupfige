import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onIdTokenChanged, signInAnonymously, signOut, type Auth, type User } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// not a secret: every Firebase web app ships this, firestore.rules do the protecting
export const CONFIG = {
  apiKey: 'AIzaSyB_e8KP5GIOLwhWrBPOOqyluDwqCCuHr7k',
  // the address the page is on (both serve /__/auth/handler): Safari drops redirect sign-ins across domains (account.ts)
  authDomain: globalThis.location?.hostname === 'hinterpfupfige.web.app' ? 'hinterpfupfige.web.app' : 'hinterpfupfige.ch',
  projectId: 'hinterpfupfige',
  storageBucket: 'hinterpfupfige.firebasestorage.app',
  messagingSenderId: '21376172044',
  appId: '1:21376172044:web:07596c59300e5315b2ae29',
};
// Web Push (VAPID) public key from Cloud Messaging, for FCM tokens; not a secret
export const VAPID_KEY = 'BJVeBTAyTtYWiq5vKPLSt5JYI1rhJ7zhGsVUSk-lfAol_wypw6kUaZk0NRbx_bjYZHZKzyqlmdi2zXNdZlxAs10';

export const app = initializeApp(CONFIG);

export const auth = getAuth(app);
export const db = getFirestore(app);
connectEmulators(auth, db);

export function connectEmulators(a: Auth, d: Firestore) {
  if (!import.meta.env.VITE_EMULATORS) return;
  connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(d, '127.0.0.1', 8080);
}

const getGoogleProfile = (u: User | null) => u?.providerData.find(p => p.providerId === 'google.com');

function toAccount(u: User | null) {
  const google = getGoogleProfile(u);
  return { uid: u?.uid ?? null, email: google ? (google.email ?? u!.email ?? '') : null };
}

// email null = guest; id-token changes also cover linking a guest to Google, which keeps the uid
export function useAccount() {
  const [account, setAccount] = useState(() => toAccount(auth.currentUser));
  // null for a moment while signing out: no stale account on screen
  useEffect(() => onIdTokenChanged(auth, u => setAccount(toAccount(u))), []);
  return account;
}

// a guest (anonymous account, kept per browser) unless signed in with Google
export function useAuth() {
  const account = useAccount();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => onIdTokenChanged(auth, u => {
    if (!u) signInAnonymously(auth).catch(e => setError(String(e.message ?? e)));
    else if (getGoogleProfile(u)) syncAccountName(u.uid).catch(() => {});
  }), []);
  return { ...account, error };
}

// back to a fresh guest; the Google account keeps its duels and its name, the device forgets it (shared laptops)
export function signOutGoogle() {
  storeName('');
  return signOut(auth);
}

// The nickname lives on the device (guests) and, once signed in with Google, in users/{uid}, so a new device
// signed in with Google doesn't ask again. On sign-in the account's name wins over the device's.
const NAME_KEY = 'hp:name';
const nameListeners = new Set<() => void>();
export const getName = () => globalThis.localStorage?.getItem(NAME_KEY) ?? ''; // also runs when prerendering, without a browser

function storeName(n: string) {
  localStorage.setItem(NAME_KEY, n);
  nameListeners.forEach(f => f());
}

export function setName(n: string) {
  storeName(n.trim());
  const u = auth.currentUser;
  if (u && getGoogleProfile(u)) setDoc(doc(db, 'users', u.uid), { name: n.trim() }).catch(() => {});
}

async function syncAccountName(uid: string) {
  const ref = doc(db, 'users', uid);
  const remote = (await getDoc(ref)).data()?.name as string | undefined;
  if (remote) storeName(remote);
  else if (getName()) await setDoc(ref, { name: getName() });
}

// re-renders when the name arrives from the account
export function useName() {
  const [name, setNameState] = useState(getName);
  useEffect(() => {
    const handleChange = () => setNameState(getName());
    nameListeners.add(handleChange);
    return () => { nameListeners.delete(handleChange); };
  }, []);
  return name;
}

// a suggestion for the nickname field, '' for guests
export const getGoogleFirstName = () => getGoogleProfile(auth.currentUser)?.displayName?.trim().split(/\s+/)[0] ?? '';
