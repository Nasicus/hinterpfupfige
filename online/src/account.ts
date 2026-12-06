import { deleteApp, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, initializeAuth, inMemoryPersistence, linkWithPopup, signInWithCredential, type AuthError, type OAuthCredential,
} from 'firebase/auth';
import { doc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import { transferSeats } from './duel';
import { auth, CONFIG, connectEmulators } from './firebase';
import { mergeBests } from './best';
import { mergeTours } from './tour';

// Guest → Google. Normally Google is linked to the guest (same uid, every duel stays). If that Google account
// already plays elsewhere, the guest's duels move over to it first, then this device switches to it.
// onMerge: the popup is done and the guest's duels are moving, which takes a few round trips
export async function signInWithGoogle(onMerge?: () => void) {
  const guest = auth.currentUser!;
  try {
    await linkWithPopup(guest, new GoogleAuthProvider());
    await guest.getIdToken(true); // fires onIdTokenChanged: no longer a guest
  } catch (e) {
    if ((e as AuthError).code !== 'auth/credential-already-in-use') throw e;
    const cred = GoogleAuthProvider.credentialFromError(e as AuthError);
    if (!cred) throw e;
    onMerge?.();
    await mergeGuestInto(cred, guest.uid);
    await signInWithCredential(auth, cred);
  }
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
    await setDoc(doc(googleDb, 'merges', user.uid), { from: guestUid, at: serverTimestamp() });
    await Promise.all([transferSeats(guestUid, user.uid), mergeTours(guestUid, user.uid, googleDb), mergeBests(guestUid, user.uid, googleDb)]);
  } finally {
    await deleteApp(app);
  }
}
