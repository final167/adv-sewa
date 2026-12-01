import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import {
  hasAuthorizedAdminRecoverySession,
  updatePasswordFromRecovery,
} from '@/integrations/supabase/adminPasswordRecovery';

type RecoveryState = 'checking' | 'ready' | 'invalid';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [recoveryState, setRecoveryState] = useState<RecoveryState>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));

    if (hashParams.get('type') !== 'recovery') {
      setRecoveryState('invalid');
      return () => {
        active = false;
      };
    }

    hasAuthorizedAdminRecoverySession().then((authorized) => {
      if (active) setRecoveryState(authorized ? 'ready' : 'invalid');
    }).catch(() => {
      if (active) setRecoveryState('invalid');
    });

    return () => {
      active = false;
    };
  }, []);

  const handleUpdatePassword = async () => {
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setSaving(true);
    try {
      await updatePasswordFromRecovery(password);
      await supabase.auth.signOut();
      toast.success('Password updated. Sign in with your new password.');
      navigate('/firebase-login', { replace: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not update password';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center px-5 py-8 page-transition">
      <Card className="w-full max-w-[420px] shadow-lg">
        <CardHeader className="text-center pb-4 pt-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            {recoveryState === 'ready' ? (
              <KeyRound className="h-6 w-6 text-primary" />
            ) : (
              <ShieldCheck className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle className="text-2xl font-bold">Reset Admin Password</CardTitle>
          <CardDescription>
            {recoveryState === 'ready'
              ? 'Choose a new password for the authorized admin account.'
              : recoveryState === 'checking'
                ? 'Checking your secure reset link…'
                : 'This reset link is invalid or has expired.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pb-8">
          {recoveryState === 'checking' && (
            <div className="flex justify-center py-3" aria-label="Checking reset link">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}

          {recoveryState === 'ready' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="new-admin-password">New password</Label>
                <Input
                  id="new-admin-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && handleUpdatePassword()}
                  placeholder="At least 6 characters"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-admin-password">Confirm new password</Label>
                <Input
                  id="confirm-admin-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && handleUpdatePassword()}
                  placeholder="Enter the new password again"
                />
              </div>
              <Button
                onClick={handleUpdatePassword}
                disabled={saving || !password || !confirmPassword}
                className="w-full"
              >
                {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Saving…</> : 'Save New Password'}
              </Button>
            </>
          )}

          {recoveryState === 'invalid' && (
            <Button onClick={() => navigate('/firebase-login', { replace: true })} className="w-full">
              Return to Login
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}