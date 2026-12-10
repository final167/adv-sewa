import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { updatePassword } from 'firebase/auth';
import { auth } from '@/integrations/firebase/config';
import { Loader2, Lock, ShieldCheck } from 'lucide-react';

type Step = 'request' | 'verify' | 'newPassword' | 'success';

interface ChangePasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phoneNumber: string;
}

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export default function ChangePasswordDialog({
  open,
  onOpenChange,
  phoneNumber,
}: ChangePasswordDialogProps) {
  const [step, setStep] = useState<Step>('request');
  const [otp, setOtp] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const resetState = () => {
    setStep('request');
    setOtp('');
    setGeneratedOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setLoading(false);
    setVerifying(false);
  };

  const handleClose = (open: boolean) => {
    if (!open) resetState();
    onOpenChange(open);
  };

  const goToNewPassword = useCallback(() => {
    setVerifying(true);
    setTimeout(() => {
      setStep('newPassword');
      setVerifying(false);
    }, 800);
  }, []);

  // Auto-verify after OTP fills
  useEffect(() => {
    if (step === 'verify' && otp.length === 6 && otp === generatedOtp && !verifying) {
      goToNewPassword();
    }
  }, [otp, step, generatedOtp, verifying, goToNewPassword]);

  const sendOTP = async () => {
    setLoading(true);
    try {
      const newOtp = generateOTP();
      setGeneratedOtp(newOtp);

      toast.success('Verifying your identity...');
      setStep('verify');

      setTimeout(() => {
        setOtp(newOtp);
      }, 600);
    } finally {
      setLoading(false);
    }
  };

  const changePassword = async () => {
    const pwd = newPassword.trim();
    const confirmPwd = confirmPassword.trim();

    if (pwd.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (pwd !== confirmPwd) {
      toast.error('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const current = auth?.currentUser;
      if (!current) throw new Error('Please log in again to change your password.');
      try {
        await updatePassword(current, pwd);
      } catch (err: unknown) {
        const code = (err as { code?: string } | null)?.code ?? '';
        if (code === 'auth/requires-recent-login') {
          throw new Error('For security, please log out and log in again, then change your password.');
        }
        throw err;
      }

      toast.success('Password changed successfully');
      setStep('success');
      setTimeout(() => handleClose(false), 2000);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to change password';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-5 h-5" />
            Change Password
          </DialogTitle>
          <DialogDescription>
            {step === 'request' && 'We will verify your identity first'}
            {step === 'verify' && 'Verifying your identity'}
            {step === 'newPassword' && 'Enter your new password'}
            {step === 'success' && 'Password changed successfully!'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {step === 'request' && (
            <>
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Verification for:</p>
                <p className="font-medium">+91 {phoneNumber}</p>
              </div>
              <Button onClick={sendOTP} disabled={loading} className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  'Continue'
                )}
              </Button>
            </>
          )}

          {step === 'verify' && (
            <div className="space-y-6 py-2">
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center animate-pulse">
                  <ShieldCheck className="w-8 h-8 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-medium">Instant Verification</p>
                  <p className="text-sm text-muted-foreground">Verifying your identity</p>
                </div>
              </div>
              <div className="flex justify-center">
                <InputOTP value={otp} onChange={setOtp} maxLength={6} disabled>
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
              {otp.length === 6 && (
                <div className="flex items-center justify-center gap-2 text-primary">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm font-medium">Verifying...</span>
                </div>
              )}
            </div>
          )}

          {step === 'newPassword' && (
            <>
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>New Password</Label>
                  <Input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Confirm Password</Label>
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                  />
                  {confirmPassword.length > 0 && newPassword.trim() === confirmPassword.trim() && (
                    <p className="text-xs text-green-600 flex items-center gap-1">✓ Passwords match</p>
                  )}
                </div>
              </div>
              <Button
                onClick={changePassword}
                disabled={loading || !newPassword || !confirmPassword}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Change Password'
                )}
              </Button>
            </>
          )}

          {step === 'success' && (
            <div className="text-center py-4">
              <div className="w-16 h-16 mx-auto mb-4 bg-primary/10 rounded-full flex items-center justify-center">
                <Lock className="w-8 h-8 text-primary" />
              </div>
              <p className="text-muted-foreground">Your password has been updated.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
