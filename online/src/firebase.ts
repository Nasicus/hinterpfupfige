import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// not a secret: every Firebase web app ships this, firestore.rules do the protecting
const app = initializeApp({
  apiKey: 'AIzaSyB_e8KP5GIOLwhWrBPOOqyluDwqCCuHr7k',
  authDomain: 'hinterpfupfige.firebaseapp.com',
  projectId: 'hinterpfupfige',
  storageBucket: 'hinterpfupfige.firebasestorage.app',
  messagingSenderId: '21376172044',
  appId: '1:21376172044:web:07596c59300e5315b2ae29',
});

export const auth = getAuth(app);
export const db = getFirestore(app);

if (import.meta.env.VITE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// anonymous account, kept per browser
export function useUid() {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => onAuthStateChanged(auth, u => {
    if (u) setUid(u.uid);
    else signInAnonymously(auth).catch(e => setError(String(e.message ?? e)));
  }), []);
  return { uid, error };
}

const NAME_KEY = 'hp:name';
export const getName = () => globalThis.localStorage?.getItem(NAME_KEY) ?? ''; // also runs when prerendering, without a browser
export const setName = (n: string) => localStorage.setItem(NAME_KEY, n.trim());
