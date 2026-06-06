import type { FirebaseUserProfile } from '@/integrations/firebase/userProfile';

export type ProfileRecord = {
  id?: string;
  uid?: string;
  user_id?: string;
  full_name: string | null;
  phone_number: string | null;
  email: string | null;
  contact_number: string | null;
  enrollment_number?: string | null;
  address?: string | null;
  avatar_url?: string | null;
  clerk_id_url?: string | null;
  verification_status?: string | null;
};

export function mapFirebaseProfileToUi(
  profile: FirebaseUserProfile | null,
  fallback?: { uid?: string; displayName?: string | null; email?: string | null }
): ProfileRecord {
  return {
    uid: profile?.uid || fallback?.uid,
    full_name: profile?.fullName || fallback?.displayName || null,
    phone_number: profile?.mobileNumber || null,
    email: profile?.email || fallback?.email || null,
    contact_number: profile?.contactNumber || profile?.mobileNumber || null,
    enrollment_number: profile?.enrollmentNumber || null,
    address: profile?.address || null,
    avatar_url: profile?.avatarUrl || null,
    clerk_id_url: profile?.clerkIdUrl || null,
    verification_status: profile?.verificationStatus || 'pending',
  };
}

export function mapUiUpdatesToFirebase(updates: Record<string, unknown>) {
  const mapped: Record<string, unknown> = {};
  if ('full_name' in updates) mapped.fullName = (updates.full_name as string | null) || '';
  if ('email' in updates) mapped.email = (updates.email as string | null) || '';
  if ('contact_number' in updates) mapped.contactNumber = (updates.contact_number as string | null) || '';
  if ('phone_number' in updates) mapped.mobileNumber = (updates.phone_number as string | null) || '';
  if ('enrollment_number' in updates) mapped.enrollmentNumber = (updates.enrollment_number as string | null) || null;
  if ('address' in updates) mapped.address = (updates.address as string | null) || null;
  if ('avatar_url' in updates) mapped.avatarUrl = (updates.avatar_url as string | null) || null;
  if ('clerk_id_url' in updates) mapped.clerkIdUrl = (updates.clerk_id_url as string | null) || null;
  if ('verification_status' in updates) mapped.verificationStatus = (updates.verification_status as string | null) || null;
  return mapped;
}