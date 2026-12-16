import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator, getAuth,
  initializeAuth, onIdTokenChanged, signInAnonymously, signOut, type Auth, type User,
} from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';

// not a secret: every Firebase web app ships this, firestore.rules do the protecting
export const CONFIG = {
  apiKey: 'AIzaSyB_e8KP5GIOLwhWrBPOOqyluDwqCCuHr7k',
  authDomain: 'hinterpfupfige.ch', // the site's own domain: Safari drops redirect sign-ins across domains (account.ts)
  projectId: 'hinterpfupfige',
  storageBucket: 'hinterpfupfige.firebasestorage.app',
  messagingSenderId: '21376172044',
  appId: '1:21376172044:web:07596c59300e5315b2ae29',
};
// Web Push (VAPID) public key from Cloud Messaging, for FCM tokens; not a secret
export const VAPID_KEY = 'BJVeBTAyTtYWiq5vKPLSt5JYI1rhJ7zhGsVUSk-lfAol_wypw6kUaZk0NRbx_bjYZHZKzyqlmdi2zXNdZlxAs10';

export const app = initializeApp(CONFIG);

// Once per device, the user getAuth kept in IndexedDB is copied to localStorage. It wins over a throwaway guest a
// timed-out start left there, as it did on the next start before. A blocked or failed read retries on the next start.
// The copy stays: a window still on the old code would see it deleted as a sign-out and make a guest.
const MOVED_KEY = 'hp:authMoved';

async function moveUserFromIndexedDb() {
  if (localStorage.getItem(MOVED_KEY)) return;
  const key = `firebase:authUser:${CONFIG.apiKey}:[DEFAULT]`;
  const user = await Promise.race([readIndexedDbUser(key), new Promise<undefined>(r => setTimeout(r, 2000))]);
  if (user === undefined) return;
  if (user) localStorage.setItem(key, JSON.stringify(user));
  localStorage.setItem(MOVED_KEY, '1');
}

// null: none stored, undefined: couldn't read
function readIndexedDbUser(key: string) {
  return new Promise<unknown>(resolve => {
    try {
      const open = indexedDB.open('firebaseLocalStorageDb');
      open.onupgradeneeded = () => { // no database yet: don't create one
        open.transaction!.abort();
        resolve(null);
      };
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const idb = open.result;
        try {
          const get = idb.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').get(key);
          get.onsuccess = () => resolve(get.result?.value ?? null);
          get.onerror = () => resolve(undefined);
        } catch {
          resolve(null); // no store: nothing ever written
        }
        idb.close(); // once the read is done
      };
    } catch {
      resolve(undefined);
    }
  });
}

// Not getAuth: it keeps the user in IndexedDB, whose read at startup times out after 2.5 s while another window holds
// the database. Auth then starts signed out and useAuth makes a throwaway guest. localStorage can't time out.
// Node (prerendering) only has stubs of these, hence getAuth there.
if (!import.meta.env.SSR) await moveUserFromIndexedDb();
export const auth = import.meta.env.SSR ? getAuth(app) : initializeAuth(app, {
  persistence: [browserLocalPersistence, browserSessionPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
export const db = getFirestore(app);
connectEmulators(auth, db);

export function connectEmulators(a: Auth, d: Firestore) {
  if (!import.meta.env.VITE_EMULATORS) return;
  connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(d, '127.0.0.1', 8080);
}

const getGoogleProfile = (u: User | null) => u?.providerData.find(p => p.providerId === 'google.com');
export const isSignedIn = (u: User | null) => !!u?.providerData.length; // with Google or an e-mail link; a guest has no provider

function toAccount(u: User | null) {
  return { uid: u?.uid ?? null, email: u && isSignedIn(u) ? (getGoogleProfile(u)?.email ?? u.email ?? '') : null };
}

// email null = guest; id-token changes also cover linking a guest to Google, which keeps the uid
export function useAccount() {
  const [account, setAccount] = useState(() => toAccount(auth.currentUser));
  // null for a moment while signing out: no stale account on screen
  useEffect(() => onIdTokenChanged(auth, u => setAccount(toAccount(u))), []);
  return account;
}

// a guest (anonymous account, kept per browser) unless signed in
export function useAuth() {
  const account = useAccount();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => onIdTokenChanged(auth, u => {
    if (!u) signInAnonymously(auth).catch(e => setError(String(e.message ?? e)));
    else if (isSignedIn(u)) syncAccountName(u.uid).catch(() => {});
  }), []);
  return { ...account, error };
}

// back to a fresh guest; the account keeps its duels and its name, the device forgets it (shared laptops)
export function signOutAccount() {
  storeName('');
  localStorage.removeItem('hp:duelShape'); // Home's placeholder rows would show this account's lists
  globalThis.indexedDB?.deleteDatabase('firebaseLocalStorageDb'); // the copy from before localStorage (moveUserFromIndexedDb)
  return signOut(auth);
}

// The nickname lives on the device (guests) and, once signed in, in users/{uid}, so a new device signed in to the
// same account doesn't ask again. On sign-in the account's name wins over the device's.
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
  if (u && isSignedIn(u)) setDoc(doc(db, 'users', u.uid), { name: n.trim() }).catch(() => {});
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
