// Firestore helpers for the parallel Firebase auth flow.
// Creates / reads `users/{uid}` documents with role + profile basics.

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './config';
import { makeReferralCode, normalizeReferralCode } from '@/lib/referral';

export type FirebaseUserRole = 'advocate' | 'clerk';

export interface FirebaseUserProfile {
  uid: string;
  fullName: string;
  email: string;
  role: FirebaseUserRole;
  mobileNumber?: string;
  contactNumber?: string;
  enrollmentNumber?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  clerkIdUrl?: string | null;
  verificationStatus?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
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
  mobileNumber?: string;
  contactNumber?: string;
  referredBy?: string;
}): Promise<void> {
  const database = ensureDb();
  const myCode = makeReferralCode(profile.uid);
  const invitedBy = normalizeReferralCode(profile.referredBy);
  await setDoc(
    doc(database, 'users', profile.uid),
    {
      uid: profile.uid,
      fullName: profile.fullName,
      email: profile.email,
      role: profile.role,
      mobileNumber: profile.mobileNumber || '',
      contactNumber: profile.contactNumber || profile.mobileNumber || '',
      referralCode: myCode,
      ...(invitedBy && invitedBy !== myCode ? { referredBy: invitedBy } : {}),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function updateUserProfile(
  uid: string,
  updates: Record<string, unknown>
): Promise<FirebaseUserProfile> {
  const database = ensureDb();
  const ref = doc(database, 'users', uid);
  await setDoc(ref, { ...updates, uid, updatedAt: serverTimestamp() }, { merge: true });
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Profile document not found.');
  return snap.data() as FirebaseUserProfile;
}

export async function getUserProfile(
  uid: string
): Promise<FirebaseUserProfile | null> {
  const database = ensureDb();
  const snap = await getDoc(doc(database, 'users', uid));
  return snap.exists() ? (snap.data() as FirebaseUserProfile) : null;
}
