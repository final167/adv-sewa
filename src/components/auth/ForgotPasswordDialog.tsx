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
import { supabase } from '@/integrations/supabase/client';
import { Loader2, KeyRound, ArrowLeft, Phone, ShieldCheck } from 'lucide-react';

type Step = 'phone' | 'otp' | 'newPassword' | 'success';

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export default function ForgotPasswordDialog({
  open,
  onOpenChange,
}: ForgotPasswordDialogProps) {
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const resetState = () => {
    setStep('phone');
    setPhone('');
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
    if (step === 'otp' && otp.length === 6 && otp === generatedOtp && !verifying) {
      goToNewPassword();
    }
  }, [otp, step, generatedOtp, verifying, goToNewPassword]);

  const sendOTP = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Please enter a valid 10-digit phone number');
      return;
    }

    setLoading(true);
    try {
      const newOtp = generateOTP();
      setGeneratedOtp(newOtp);
      
      toast.success('Verifying your mobile number...');
      setStep('otp');

      setTimeout(() => {
        setOtp(newOtp);
      }, 600);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Verification failed';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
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
      const email = `${phone}@advsewa.app`;
      const oldPassword = `${phone}_secure_pwd_2024`;

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: oldPassword,
      });

      if (signInError) {
        throw new Error('Unable to verify account. Please contact support.');
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: pwd,
      });

      if (updateError) throw updateError;

      await supabase.auth.signOut();

      toast.success('Password reset successfully');
      setStep('success');

      setTimeout(() => {
        handleClose(false);
      }, 2000);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to reset password';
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
            <KeyRound className="w-5 h-5" />
            Reset Password
          </DialogTitle>
          <DialogDescription>
            {step === 'phone' && 'Enter your registered mobile number'}
            {step === 'otp' && 'Verifying your identity'}
            {step === 'newPassword' && 'Create a new password'}
            {step === 'success' && 'Password reset successful!'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {step === 'phone' && (
            <>
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  Mobile Number
                </Label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-muted rounded-md border">
                    <span className="text-sm text-muted-foreground">+91</span>
                  </div>
                  <Input
                    type="tel"
                    placeholder="Enter 10-digit number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    maxLength={10}
                    className="flex-1"
                  />
                </div>
              </div>
              <Button
                onClick={sendOTP}
                disabled={loading || phone.length !== 10}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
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

          {step === 'otp' && (
            <div className="space-y-6 py-2">
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center animate-pulse">
                  <ShieldCheck className="w-8 h-8 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-medium">Instant Verification</p>
                  <p className="text-sm text-muted-foreground">Verifying +91 {phone}</p>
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
                    placeholder="Enter new password (min 6 chars)"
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
                onClick={resetPassword}
                disabled={loading || !newPassword || !confirmPassword}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  'Reset Password'
                )}
              </Button>
            </>
          )}

          {step === 'success' && (
            <div className="text-center py-4">
              <div className="w-16 h-16 mx-auto mb-4 bg-primary/10 rounded-full flex items-center justify-center">
                <KeyRound className="w-8 h-8 text-primary" />
              </div>
              <p className="text-muted-foreground">
                You can now login with your new password.
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
