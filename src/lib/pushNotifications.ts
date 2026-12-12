// Real push notifications (work when the app is closed).
// Needs: Blaze plan, the Cloud Function in /functions, and a Web Push key
// (Firebase console -> Project settings -> Cloud Messaging -> Web Push certificates)
// saved as VITE_FIREBASE_VAPID_KEY. Without the key this does nothing (safe).

import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, firebaseApp } from '@/integrations/firebase/config';

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;

export const pushConfigured = Boolean(VAPID_KEY);

/** Registers this device for push and saves its token. Returns true if saved. */
export async function registerPush(userId: string): Promise<boolean> {
  try {
    if (!VAPID_KEY || !db || !firebaseApp || typeof window === 'undefined') return false;
    if (!('serviceWorker' in navigator) || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;

    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    if (!(await isSupported())) return false;

    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const token = await getToken(getMessaging(firebaseApp), {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: reg,
    });
    if (!token) return false;

    await setDoc(
      doc(db, 'fcm_tokens', token),
      { user_id: userId, token, updated_at: serverTimestamp() },
      { merge: true }
    );
    return true;
  } catch (e) {
    console.warn('[push] register failed (non-fatal):', e);
    return false;
  }
}
