import { supabase } from '@/integrations/supabase/client';

const ADMIN_ACCOUNT_EMAIL = 'admin@advsewa.app';

export async function requestAdminPasswordReset(): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(ADMIN_ACCOUNT_EMAIL, {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) throw error;
}

async function verifyAuthorizedAdminRecoverySession(): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!data.user || data.user.email?.toLowerCase() !== ADMIN_ACCOUNT_EMAIL) {
    throw new Error('This password reset session is invalid or expired.');
  }

  const { data: role, error: roleError } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', data.user.id)
    .maybeSingle();
  if (roleError) throw roleError;
  if (role?.role !== 'admin') {
    throw new Error('This password reset session is invalid or expired.');
  }
}

export async function hasAuthorizedAdminRecoverySession(): Promise<boolean> {
  try {
    await verifyAuthorizedAdminRecoverySession();
    return true;
  } catch {
    return false;
  }
}

export async function updatePasswordFromRecovery(password: string): Promise<void> {
  await verifyAuthorizedAdminRecoverySession();

  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}