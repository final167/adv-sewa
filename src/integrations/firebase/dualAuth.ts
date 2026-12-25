// Account helpers for Advocate / Clerk (Firebase Auth + Firestore profile).
//
// The file keeps its historical name so existing screens keep working, but
// everything now runs on Firebase only:
// - Signup: create the Firebase user, then the Firestore `users/{uid}`
//   profile (which stores the role). The user is signed out afterwards.
// - Login: sign in with Firebase and read the role from `users/{uid}`.

import { signInWithEmail, signUpWithEmail, signOutFirebase } from './auth';
import { createUserProfile, getUserProfile, type FirebaseUserRole } from './userProfile';
import { sendEmailVerification } from 'firebase/auth';

export interface DualSignUpInput {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  role: FirebaseUserRole;
  /** Mobile-first signup: no real mailbox, so skip the verification email. */
  skipEmailVerification?: boolean;
  /** Optional invite code entered at signup. */
  referredBy?: string;
}

export async function dualSignUp(input: DualSignUpInput): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();

  // 1) Firebase signup (also signs the new user in)
  const fbUser = await signUpWithEmail(email, input.password, fullName);

  // 2) Firestore profile document (holds the role)
  try {
    await createUserProfile({
      uid: fbUser.uid,
      fullName,
      email,
      role: input.role,
      mobileNumber: phone,
      contactNumber: phone,
      referredBy: input.referredBy,
    });
  } catch (e) {
    try { await signOutFirebase(); } catch { /* ignore */ }
    throw e;
  }

  // 3) Verification email (email-based signups only)
  if (!input.skipEmailVerification) {
    try {
      await sendEmailVerification(fbUser);
    } catch (e) {
      console.error('[dualSignUp] verification email failed (non-fatal):', e);
    }
  }

  // 4) Sign out - the user logs in explicitly afterwards.
  try { await signOutFirebase(); } catch { /* ignore */ }
}

export interface DualSignInResult {
  role: 'advocate' | 'clerk' | null;
}

export async function dualSignIn(
  email: string,
  password: string,
  // DEMO / TEST ONLY: when the demo OTP (123456) has been verified we skip
  // the email-verification-link requirement. Remove with the demo OTP flow.
  options?: { demoOtpVerified?: boolean }
): Promise<DualSignInResult> {
  const cleanEmail = email.trim().toLowerCase();

  const fbUser = await signInWithEmail(cleanEmail, password);

  if (!fbUser.emailVerified && !options?.demoOtpVerified) {
    await signOutFirebase();
    const err = new Error('email-not-verified');
    err.name = 'EmailNotVerifiedError';
    throw err;
  }

  const profile = await getUserProfile(fbUser.uid).catch(() => null);
  const role = profile?.role === 'advocate' || profile?.role === 'clerk' ? profile.role : null;
  return { role };
}

export async function dualSignOut(): Promise<void> {
  try { await signOutFirebase(); } catch { /* ignore */ }
}
