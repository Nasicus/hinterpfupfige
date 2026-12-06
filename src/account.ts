import { deleteApp, initializeApp } from 'firebase/app';
import {
  getRedirectResult, GoogleAuthProvider, initializeAuth, inMemoryPersistence, linkWithPopup, linkWithRedirect, signInWithCredential,
  type AuthError, type OAuthCredential,
} from 'firebase/auth';
import { deleteDoc, doc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import { transferSeats } from './duel';
import { auth, CONFIG, connectEmulators } from './firebase';
import { mergeBests } from './best';
import { mergeTours } from './tour';

// Guest → Google. Normally Google is linked to the guest (same uid, every duel stays). If that Google account
// already plays elsewhere, the guest's duels move over to it first, then this device switches to it.
// onMerge: the popup is done and the guest's duels are moving, which takes a few round trips
export async function signInWithGoogle(onMerge?: () => void) {
  const guest = auth.currentUser!;
  if (isStandalone()) return linkWithRedirect(guest, new GoogleAuthProvider()); // leaves the page; finishGoogleRedirect picks up
  try {
    await linkWithPopup(guest, new GoogleAuthProvider());
    await guest.getIdToken(true); // fires onIdTokenChanged: no longer a guest
  } catch (e) {
    await mergeOnConflict(e, guest.uid, onMerge);
  }
}

// Home-screen apps can't do the popup (iPhone: never; and push only works there), so the page goes to Google and
// comes back. getRedirectResult is null on every other start.
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export async function finishGoogleRedirect() {
  try {
    const res = await getRedirectResult(auth);
    await res?.user.getIdToken(true);
  } catch (e) {
    await mergeOnConflict(e, auth.currentUser!.uid);
  }
}

async function mergeOnConflict(e: unknown, guestUid: string, onMerge?: () => void) {
  if ((e as AuthError).code !== 'auth/credential-already-in-use') throw e;
  const cred = GoogleAuthProvider.credentialFromError(e as AuthError);
  if (!cred) throw e;
  onMerge?.();
  await mergeGuestInto(cred, guestUid);
  await signInWithCredential(auth, cred);
}

// The Google account consents by writing merges/{its uid} = { from: guest } from a throwaway second app instance
// signed in as it; firestore.rules only let the guest hand its seats to an account that left that note.
async function mergeGuestInto(cred: OAuthCredential, guestUid: string) {
  const app = initializeApp(CONFIG, `merge-${Date.now()}`);
  try {
    const googleAuth = initializeAuth(app, { persistence: inMemoryPersistence });
    const googleDb = getFirestore(app);
    connectEmulators(googleAuth, googleDb);
    const { user } = await signInWithCredential(googleAuth, cred);
    const consent = doc(googleDb, 'merges', user.uid);
    await setDoc(consent, { from: guestUid, at: serverTimestamp() });
    try {
      await Promise.all([transferSeats(guestUid, user.uid), mergeTours(guestUid, user.uid, googleDb), mergeBests(guestUid, user.uid, googleDb)]);
    } finally {
      await deleteDoc(consent); // one-time, also after a failure: the old guest session can't hand over anything later
    }
  } finally {
    await deleteApp(app);
  }
}
