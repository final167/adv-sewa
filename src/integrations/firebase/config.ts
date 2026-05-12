// Firebase configuration
// Values are read from Vite env variables (VITE_FIREBASE_*).
// Provide them via your environment / Lovable build secrets.
// These are publishable (web) keys — safe to expose in client code.

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  dbInstance = getFirestore(app);

  // Persist auth across refreshes (localStorage)
  setPersistence(authInstance, browserLocalPersistence).catch((err) => {
    // Non-fatal — fall back to default persistence
    console.warn('[firebase] setPersistence failed:', err);
  });
} else {
  console.warn(
    '[firebase] Firebase env vars are not set. Skipping initialization. ' +
      'Set VITE_FIREBASE_* variables to enable Firebase.'
  );
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;
