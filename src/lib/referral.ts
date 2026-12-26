// Invite codes: every user gets a short code (ADV + 5 letters/digits taken from their id).
// A new user can enter a code at signup; the admin checks it (Setup -> Invites) once that
// user's first order is complete and then pays the reward by UPI.

export function makeReferralCode(uid: string): string {
  const clean = (uid || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return 'ADV' + clean.slice(0, 5).padEnd(5, 'X');
}

export function normalizeReferralCode(input: string | null | undefined): string {
  return (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function inviteLink(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/firebase-signup?ref=${encodeURIComponent(code)}`;
}

export function inviteMessage(code: string, discountPercent = 20): string {
  return (
    `I use Adv Sewa for court work (e-filing, vakalatnama, Supreme Court defect curing, typing and more) through verified clerks.\n\n` +
    `Sign up with my code ${code}: get ${discountPercent}% off your first order (once your profile is verified).\n` +
    `Sign up here: ${inviteLink(code)}`
  );
}
