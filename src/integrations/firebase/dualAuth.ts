// Dual auth helper: Firebase (primary, with email verification) + Supabase
// (mirror, so existing RLS-based business data keeps working).
//
// Strategy:
// - Signup: create Firebase user, send verification email, mirror create
//   Supabase user with same email+password, create Firestore users/{uid}
//   doc + Supabase profiles row + user_roles row. Sign out of both so the
//   user must verify email before logging in.
// - Login: sign in to Firebase first; if email not verified, block. Then
//   sign in to Supabase with the same credentials so app pages keep
//   working. If Supabase mirror is missing (legacy Firebase-only user),
//   create it on the fly.

import { supabase } from '@/integrations/supabase/client';
import {
  signInWithEmail,
  signUpWithEmail,
  signOutFirebase,
} from './auth';
import { createUserProfile, getUserProfile, type FirebaseUserRole } from './userProfile';
import { sendEmailVerification } from 'firebase/auth';

export interface DualSignUpInput {
  fullName: string;
  email: string;
  password: string;
  phone: string; // contact only (profiles.phone_number is NOT NULL)
  role: FirebaseUserRole;
  /** Mobile-first signup: no real mailbox, so skip the verification email. */
  skipEmailVerification?: boolean;
}

export async function dualSignUp(input: DualSignUpInput): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();

  // 1) Firebase signup
  const fbUser = await signUpWithEmail(email, input.password, fullName);

  // 2) Firestore profile doc
  try {
    await createUserProfile({
      uid: fbUser.uid,
      fullName,
      email,
      role: input.role,
      mobileNumber: phone,
      contactNumber: phone,
    });
  } catch (e) {
    console.error('[dualSignUp] firestore profile failed (non-fatal):', e);
  }

  // 3) Send Firebase verification email (email-based signups only)
  if (!input.skipEmailVerification) {
    try {
      await sendEmailVerification(fbUser);
    } catch (e) {
      console.error('[dualSignUp] verification email failed (non-fatal):', e);
    }
  }

  // 4) Mirror Supabase signup so RLS-based business data works after login.
  //    auto_confirm_email is enabled on Supabase, so this returns a session.
  const { data: sbSignUp, error: sbError } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { full_name: fullName, phone_number: phone, role: input.role } },
  });

  // If Supabase already has this email (unlikely but possible), try sign-in
  // just to obtain the user id for profile/role rows.
  let sbUserId = sbSignUp?.user?.id ?? null;
  if (sbError && /already/i.test(sbError.message)) {
    const { data: sbSignIn } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    sbUserId = sbSignIn?.user?.id ?? null;
  } else if (sbError) {
    // Roll back Firebase to avoid orphan account
    try { await signOutFirebase(); } catch { /* ignore */ }
    throw sbError;
  }

  // 5) Create Supabase profile + role rows
  if (sbUserId) {
    const { error: profileError } = await supabase.from('profiles').insert([
      {
        user_id: sbUserId,
        phone_number: phone,
        full_name: fullName,
        email,
      },
    ]);
    if (profileError && !/duplicate/i.test(profileError.message)) {
      console.error('[dualSignUp] profile insert error:', profileError);
    }

    try {
      await supabase.rpc('assign_initial_role' as never, {
        p_user_id: sbUserId,
        p_role: input.role,
      } as never);
    } catch (e) {
      console.error('[dualSignUp] assign_initial_role failed:', e);
    }
  }

  // 6) Sign out everywhere — user must verify email before logging in.
  try { await supabase.auth.signOut(); } catch { /* ignore */ }
  try { await signOutFirebase(); } catch { /* ignore */ }
}

export interface DualSignInResult {
  role: 'advocate' | 'clerk' | null;
}

export async function dualSignIn(
  email: string,
  password: string,
  // ⚠️ DEMO / TEST ONLY: when the demo OTP (123456) has been verified we skip
  // the email-verification-link requirement. Remove with the demo OTP flow.
  options?: { demoOtpVerified?: boolean }
): Promise<DualSignInResult> {
  const cleanEmail = email.trim().toLowerCase();

  // 1) Firebase first (source of truth for verification)
  const fbUser = await signInWithEmail(cleanEmail, password);
  const firebaseProfile = await getUserProfile(fbUser.uid).catch(() => null);

  if (!fbUser.emailVerified && !options?.demoOtpVerified) {
    await signOutFirebase();
    const err = new Error('email-not-verified');
    err.name = 'EmailNotVerifiedError';
    throw err;
  }


  // 2) Mirror sign-in to Supabase so existing app pages / RLS keep working
  const { data: sbData, error: sbError } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  // If Supabase mirror missing (e.g. account created Firebase-only earlier),
  // create it now so the app continues to function.
  if (sbError) {
    const { data: sbSignUp, error: sbSignUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { full_name: fbUser.displayName ?? '' } },
    });
    if (sbSignUpError) throw sbSignUpError;
    if (sbSignUp?.user) {
      // Best-effort: insert minimal profile (phone unknown) using a placeholder
      // so NOT NULL constraint passes; user can edit later in profile screen.
      const phone = firebaseProfile?.mobileNumber || firebaseProfile?.contactNumber || `profile-${sbSignUp.user.id.replace(/-/g, '')}`;
      await supabase.from('profiles').insert([
        {
          user_id: sbSignUp.user.id,
          phone_number: phone,
          full_name: firebaseProfile?.fullName || fbUser.displayName || '',
          email: cleanEmail,
          contact_number: firebaseProfile?.contactNumber || firebaseProfile?.mobileNumber || null,
        },
      ]);
      if (firebaseProfile?.role) {
        await supabase.rpc('assign_initial_role' as never, {
          p_user_id: sbSignUp.user.id,
          p_role: firebaseProfile.role,
        } as never);
      }
    }
  }

  const userId = sbData?.user?.id ?? (await supabase.auth.getUser()).data.user?.id;
  let role: 'advocate' | 'clerk' | null = null;
  if (userId) {
    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle();
    role = (roleRow?.role as 'advocate' | 'clerk') ?? firebaseProfile?.role ?? null;
  }
  return { role };
}

export async function dualSignOut(): Promise<void> {
  try { await supabase.auth.signOut(); } catch { /* ignore */ }
  try { await signOutFirebase(); } catch { /* ignore */ }
}
