import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onIdTokenChanged, signInAnonymously, signOut, type Auth, type User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// not a secret: every Firebase web app ships this, firestore.rules do the protecting
export const CONFIG = {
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

export function connectEmulators(a: Auth, d: Firestore) {
  if (!import.meta.env.VITE_EMULATORS) return;
  connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(d, '127.0.0.1', 8080);
}

function toAccount(u: User | null) {
  const google = u?.providerData.find(p => p.providerId === 'google.com');
  return { uid: u?.uid ?? null, email: google ? (google.email ?? u!.email ?? '') : null };
}

// a guest (anonymous account, kept per browser) unless signed in with Google; email null = guest
export function useAuth() {
  const [account, setAccount] = useState(() => toAccount(auth.currentUser));
  const [error, setError] = useState<string | null>(null);
  // id-token changes also cover linking a guest to Google, which keeps the uid
  useEffect(() => onIdTokenChanged(auth, u => {
    setAccount(toAccount(u)); // null for a moment while signing out: no stale account on screen
    if (!u) signInAnonymously(auth).catch(e => setError(String(e.message ?? e)));
  }), []);
  return { ...account, error };
}

// back to a fresh guest; the Google account keeps its duels
export const signOutGoogle = () => signOut(auth);

const NAME_KEY = 'hp:name';
export const getName = () => globalThis.localStorage?.getItem(NAME_KEY) ?? ''; // also runs when prerendering, without a browser
export const setName = (n: string) => localStorage.setItem(NAME_KEY, n.trim());
