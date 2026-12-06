import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { app, db, VAPID_KEY } from './firebase';
import type { Lang } from './i18n';

// Push when it's your turn, sent by functions/src/index.ts. Each device that allowed notifications keeps its FCM
// token in users/{uid}/devices/{token} = { lang }, under whoever is signed in on it.

const SAVED_KEY = 'hp:push'; // "uid token lang" as last saved, so a reload doesn't write again
// turned off in the menu: the browser keeps its permission (a page can't take it back), the device just has no token
const MUTED_KEY = 'hp:pushMuted';

// off: never allowed on this device; muted: allowed, then turned off in the menu
type PushState = 'unsupported' | 'denied' | 'off' | 'muted' | 'on';

export function getPushState(): PushState {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return localStorage.getItem(MUTED_KEY) ? 'muted' : 'on';
  return Notification.permission === 'denied' ? 'denied' : 'off';
}

// on every start and account switch: tokens rotate, and the device follows whoever is signed in
export async function syncPush(uid: string, lang: Lang) {
  if (getPushState() !== 'on') return;
  const token = await getDeviceToken();
  if (getPushState() !== 'on') return; // muted while the token was coming
  const saved = `${uid} ${token} ${lang}`;
  if (localStorage.getItem(SAVED_KEY) === saved) return;
  await setDoc(doc(db, 'users', uid, 'devices', token), { lang, updatedAt: serverTimestamp() });
  localStorage.setItem(SAVED_KEY, saved);
}

// the permission prompt needs a tap; false when the user says no
export async function enablePush(uid: string, lang: Lang) {
  if (await Notification.requestPermission() !== 'granted') return false;
  localStorage.removeItem(MUTED_KEY);
  await syncPush(uid, lang);
  return true;
}

export function mutePush(uid: string) {
  localStorage.setItem(MUTED_KEY, '1');
  return removePush(uid);
}

// before signing out: the account's pushes stop coming to this device
export async function removePush(uid: string) {
  const [savedUid, token] = (localStorage.getItem(SAVED_KEY) ?? '').split(' ');
  if (savedUid !== uid || !token) return;
  localStorage.removeItem(SAVED_KEY);
  await deleteDoc(doc(db, 'users', uid, 'devices', token));
}

// loaded only once someone allowed notifications
async function getDeviceToken() {
  // ready, not register(): subscribing needs the worker active, not still installing
  const reg = navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  const [{ getMessaging, getToken }, active] = await Promise.all([import('firebase/messaging'), reg]);
  return getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: active });
}
