// Firestore helpers for the parallel Firebase auth flow.
// Creates / reads `users/{uid}` documents with role + profile basics.

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './config';

export type FirebaseUserRole = 'advocate' | 'clerk';

export interface FirebaseUserProfile {
  uid: string;
  fullName: string;
  email: string;
  role: FirebaseUserRole;
  createdAt?: unknown;
}

function ensureDb() {
  if (!db) throw new Error('Firestore is not initialized.');
  return db;
}

export async function createUserProfile(profile: {
  uid: string;
  fullName: string;
  email: string;
  role: FirebaseUserRole;
}): Promise<void> {
  const database = ensureDb();
  await setDoc(
    doc(database, 'users', profile.uid),
    {
      uid: profile.uid,
      fullName: profile.fullName,
      email: profile.email,
      role: profile.role,
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function getUserProfile(
  uid: string
): Promise<FirebaseUserProfile | null> {
  const database = ensureDb();
  const snap = await getDoc(doc(database, 'users', uid));
  return snap.exists() ? (snap.data() as FirebaseUserProfile) : null;
}
