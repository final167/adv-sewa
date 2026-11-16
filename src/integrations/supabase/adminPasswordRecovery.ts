import { supabase } from '@/integrations/supabase/client';

const ADMIN_ACCOUNT_EMAIL = 'admin@advsewa.app';

export async function requestAdminPasswordReset(): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(ADMIN_ACCOUNT_EMAIL, {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) throw error;
}

export async function updatePasswordFromRecovery(password: string): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!data.user) throw new Error('This password reset session is invalid or expired.');

  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}