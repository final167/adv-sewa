// Reusable Firebase Auth helpers.
// Designed for future migration from the current demo OTP flow to
// Firebase email/password authentication. UI is not changed yet.

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged,
  updateProfile,
  type User,
  type Unsubscribe,
} from 'firebase/auth';
import { auth } from './config';

function ensureAuth() {
  if (!auth) {
    throw new Error(
      'Firebase Auth is not initialized. Check VITE_FIREBASE_* env vars.'
    );
  }
  return auth;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const a = ensureAuth();
  const cred = await createUserWithEmailAndPassword(a, email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName });
  }
  return cred.user;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  const a = ensureAuth();
  const cred = await signInWithEmailAndPassword(a, email, password);
  return cred.user;
}

export async function resetPassword(email: string): Promise<void> {
  const a = ensureAuth();
  await sendPasswordResetEmail(a, email);
}

export async function signOutFirebase(): Promise<void> {
  const a = ensureAuth();
  await fbSignOut(a);
}

export function getCurrentFirebaseUser(): User | null {
  return auth?.currentUser ?? null;
}

export function subscribeToAuthChanges(
  cb: (user: User | null) => void
): Unsubscribe {
  if (!auth) {
    // Return a no-op unsubscribe so callers don't crash before config is set.
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

// Phone-number based mapping helper — mirrors the convention used by the
// existing Supabase login (`<phone>@advsewa.app`). Useful when migrating
// the current phone+password flow to Firebase email/password.
export function phoneToEmail(phone: string): string {
  return `${phone}@advsewa.app`;
}
