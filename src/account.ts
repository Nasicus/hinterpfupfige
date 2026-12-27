import { deleteApp, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider, getRedirectResult, GoogleAuthProvider, initializeAuth, inMemoryPersistence, isSignInWithEmailLink, linkWithPopup,
  linkWithRedirect, onIdTokenChanged, sendSignInLinkToEmail, signInWithCredential, updateCurrentUser,
  type AuthCredential, type AuthError, type User,
} from 'firebase/auth';
import { deleteDoc, doc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import { transferSeats } from './duel';
import { auth, CONFIG, connectEmulators, isSignedIn } from './firebase';
import { mergeBests } from './best';
import { mergeDailies } from './daily';
import { mergeMisses } from './misses';
import { mergeTours } from './tour';
import type { Lang } from './i18n';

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
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export async function finishGoogleRedirect() {
  try {
    const res = await getRedirectResult(auth);
    await res?.user.getIdToken(true);
  } catch (e) {
    await mergeOnConflict(e, auth.currentUser!.uid);
  }
}

async function mergeOnConflict(e: unknown, guestUid: string, onMerge?: () => void) {
  // email-already-in-use: the Google address already signed in by e-mail link, an account Google sign-in leads to as well
  const code = (e as AuthError).code;
  if (code !== 'auth/credential-already-in-use' && code !== 'auth/email-already-in-use') throw e;
  const cred = GoogleAuthProvider.credentialFromError(e as AuthError);
  if (!cred) throw e;
  onMerge?.();
  await mergeGuestInto(cred, guestUid);
}

// Guest → e-mail account, by a link sent to the address. Always through the merge, even for a new address: the link
// works once, and linking it to the guest uses it up also when that fails because the address already has an account.
const EMAIL_KEY = 'hp:emailForSignIn'; // the address the last link went to: opening the link here needs no typing

export async function sendEmailLink(email: string, lang: Lang) {
  auth.languageCode = lang === 'en' ? 'en' : 'de';
  await sendSignInLinkToEmail(auth, email, { url: `${location.origin}/`, handleCodeInApp: true });
  localStorage.setItem(EMAIL_KEY, email);
}

export const getLinkEmail = () => globalThis.localStorage?.getItem(EMAIL_KEY) ?? null; // also runs when prerendering
export const forgetLinkEmail = () => localStorage.removeItem(EMAIL_KEY);
export const isEmailLink = (link: string) => isSignInWithEmailLink(auth, link);

// The link this page was opened with, taken out of the address bar right away (it's a one-time password) and
// handed out once: StrictMode runs effects twice. Home-screen apps get it pasted instead, as mail opens it in the browser.
let openedLink = globalThis.location && isEmailLink(location.href) ? location.href : null;
if (openedLink) history.replaceState(null, '', location.pathname);

export function takeOpenedEmailLink() {
  const link = openedLink;
  openedLink = null;
  return link;
}

export async function signInWithEmailLink(email: string, link: string) {
  const guest = await getUser();
  if (isSignedIn(guest)) return; // only guests are offered the link
  await mergeGuestInto(EmailAuthProvider.credentialWithLink(email, link), guest.uid);
  forgetLinkEmail();
}

// right after start the guest isn't loaded yet (useAuth signs one in where there is none)
function getUser() {
  return new Promise<User>(resolve => {
    const off = onIdTokenChanged(auth, u => {
      if (!u) return;
      off();
      resolve(u);
    });
  });
}

// The account consents by writing merges/{its uid} = { from: guest } from a throwaway second app instance
// signed in as it; firestore.rules only let the guest hand its seats to an account that left that note.
// Then this device takes over that session: an e-mail link can't sign in a second time.
async function mergeGuestInto(cred: AuthCredential, guestUid: string) {
  const app = initializeApp(CONFIG, `merge-${Date.now()}`);
  try {
    const accountAuth = initializeAuth(app, { persistence: inMemoryPersistence });
    const accountDb = getFirestore(app);
    connectEmulators(accountAuth, accountDb);
    const { user } = await signInWithCredential(accountAuth, cred);
    const consent = doc(accountDb, 'merges', user.uid);
    await setDoc(consent, { from: guestUid, at: serverTimestamp() });
    try {
      await mergeMisses(guestUid, user.uid, accountDb);
      await Promise.all([
        transferSeats(guestUid, user.uid), mergeTours(guestUid, user.uid, accountDb), mergeBests(guestUid, user.uid, accountDb),
        mergeDailies(guestUid, user.uid, accountDb),
      ]);
    } finally {
      await deleteDoc(consent); // one-time, also after a failure: the old guest session can't hand over anything later
    }
    await updateCurrentUser(auth, user);
  } finally {
    await deleteApp(app);
  }
}
