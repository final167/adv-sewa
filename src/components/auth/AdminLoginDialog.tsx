import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Eye, EyeOff, MailCheck, Shield, Loader2 } from 'lucide-react';
import { requestAdminPasswordReset } from '@/integrations/supabase/adminPasswordRecovery';

interface AdminLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminLoginDialog({ open, onOpenChange }: AdminLoginDialogProps) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleAdminLogin = async () => {
    if (!password || loading) return;
    setLoading(true);
    try {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: 'admin@advsewa.app',
        password,
      });

      if (signInError) throw signInError;
      if (!signInData.user) throw new Error('Admin sign-in failed');

      const { data: existingRole, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', signInData.user.id)
        .maybeSingle();

      if (roleError) throw roleError;
      if (existingRole?.role !== 'admin') {
        await supabase.auth.signOut();
        throw new Error('This account is not authorized for admin access');
      }

      toast.success('Admin login successful!');
      setPassword('');
      onOpenChange(false);
      navigate('/admin', { replace: true });
    } catch (error: unknown) {
      try { await supabase.auth.signOut(); } catch { /* ignore cleanup errors */ }
      const errorMessage = error instanceof Error ? error.message : 'Admin login failed';
      if (/invalid login credentials/i.test(errorMessage)) {
        toast.error('Invalid admin account password. Use the current password for the authorized admin account.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPassword('');
    setShowPassword(false);
    setResetSent(false);
    onOpenChange(false);
  };

  const handleForgotPassword = async () => {
    if (resetLoading) return;
    setResetLoading(true);
    try {
      await requestAdminPasswordReset();
      setResetSent(true);
    } catch {
      toast.error('Could not request a reset. Please try again later.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2">
            <div className="w-12 h-12 bg-destructive/10 rounded-full flex items-center justify-center">
              <Shield className="w-6 h-6 text-destructive" />
            </div>
          </div>
          <DialogTitle className="text-center">Admin Access</DialogTitle>
          <DialogDescription className="text-center">
            {resetSent
              ? 'If the authorized account can receive email, password reset instructions have been sent to its registered address.'
              : 'Use the current password for the authorized admin account. The logo taps only open this sign-in screen.'}
          </DialogDescription>
        </DialogHeader>

        {resetSent ? (
          <div className="space-y-4 py-4 text-center">
            <MailCheck className="mx-auto h-9 w-9 text-primary" />
            <Button variant="outline" className="w-full" onClick={() => setResetSent(false)}>
              Back to Admin Login
            </Button>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  className="pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2 rounded-lg"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </div>
            <Button
              onClick={handleAdminLogin}
              disabled={loading || !password}
              className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
            >
              {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying...</> : 'Continue'}
            </Button>
            <div className="flex justify-center">
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-sm"
                onClick={handleForgotPassword}
                disabled={resetLoading}
              >
                {resetLoading ? <><Loader2 className="h-4 w-4 animate-spin" />Sending reset link…</> : 'Forgot password?'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
