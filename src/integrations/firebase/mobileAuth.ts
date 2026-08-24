// Mobile-number-first auth helpers.
//
// The underlying authentication system is UNCHANGED: Firebase Auth
// (email/password) remains the source of truth, mirrored into Supabase.
// This module only maps a mobile number -> the account's login email so the
// user-facing UI can be mobile-first.
//
// - Existing users: their login email is resolved from the `profiles` table
//   (phone_number / contact_number) via the `get_login_email_for_phone` RPC.
// - New mobile-first signups: a stable internal login email is derived from
//   the mobile number (`<10-digit>@advsewa.app`, the same convention the legacy phone login already used). It is never shown to
//   the user and is only an internal identifier for Firebase/Supabase.

import { supabase } from '@/integrations/supabase/client';

export const MOBILE_EMAIL_DOMAIN = 'advsewa.app';

export function normalizeMobile(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  // Strip Indian country code if present
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function isValidMobile(input: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizeMobile(input));
}

/** Internal login email derived from a mobile number (never shown to users). */
export function mobileToLoginEmail(mobile: string): string {
  return `${normalizeMobile(mobile)}@${MOBILE_EMAIL_DOMAIN}`;
}

/**
 * Resolve the login email for a mobile number.
 * Falls back to the derived internal email for mobile-first accounts.
 */
export async function resolveLoginEmail(mobile: string): Promise<string> {
  const clean = normalizeMobile(mobile);
  try {
    const { data, error } = await supabase.rpc(
      'get_login_email_for_phone' as never,
      { p_phone: clean } as never
    );
    const found = data as unknown;
    if (!error && typeof found === 'string' && found.includes('@')) {
      return found.trim().toLowerCase();
    }
  } catch (e) {
    console.error('[resolveLoginEmail] lookup failed:', e);
  }
  return mobileToLoginEmail(clean);
}
