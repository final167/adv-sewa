import { sendEmailVerification } from 'firebase/auth';
import { signInWithEmail, signOutFirebase } from './auth';

// Re-sends a Firebase verification email by briefly signing in with the
// provided credentials. Signs the user back out immediately afterwards so
// the "unverified = no access" rule still holds.
export async function resendVerificationEmail(
  email: string,
  password: string
): Promise<void> {
  const user = await signInWithEmail(email.trim().toLowerCase(), password);
  try {
    await sendEmailVerification(user);
  } finally {
    try { await signOutFirebase(); } catch { /* ignore */ }
  }
}
