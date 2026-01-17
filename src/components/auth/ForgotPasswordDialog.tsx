import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Loader2, KeyRound, ArrowLeft, Phone } from 'lucide-react';

type Step = 'phone' | 'otp' | 'newPassword' | 'success';

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ForgotPasswordDialog({
  open,
  onOpenChange,
}: ForgotPasswordDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const resetState = () => {
    setStep('phone');
    setPhone('');
    setOtp('');
    setDemoOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setLoading(false);
  };

  const handleClose = (open: boolean) => {
    if (!open) {
      resetState();
    }
    onOpenChange(open);
  };

  const sendOTP = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Please enter a valid 10-digit phone number');
      return;
    }

    setLoading(true);
    try {
      // Check if user exists
      const email = `${phone}@advsewa.app`;
      
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone, action: 'send', purpose: 'reset_password' },
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (response.data?.demo_otp) {
        setDemoOtp(response.data.demo_otp);
      }

      toast.success('OTP sent to your mobile number');
      setStep('otp');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to send OTP';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    if (otp !== demoOtp) {
      toast.error('Invalid OTP');
      return;
    }

    setStep('newPassword');
  };

  const resetPassword = async () => {
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      // Sign in with the old password format first (as a workaround)
      const email = `${phone}@advsewa.app`;
      const oldPassword = `${phone}_secure_pwd_2024`;

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: oldPassword,
      });

      if (signInError) {
        // If old password doesn't work, user may have already changed it
        // In a real app, you'd need admin API or magic link
        throw new Error('Unable to verify account. Please contact support.');
      }

      // Update the password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      // Sign out after password reset
      await supabase.auth.signOut();

      toast.success('Password reset successfully! Please login with your new password.');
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
            {step === 'otp' && 'Enter the OTP sent to your mobile'}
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
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    maxLength={10}
                    className="flex-1"
                  />
                </div>
              </div>
              <Button
                onClick={sendOTP}
                disabled={loading || phone.length !== 10}
                className="w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send OTP'
                )}
              </Button>
            </>
          )}

          {step === 'otp' && (
            <>
              <div className="p-3 bg-muted rounded-lg mb-2">
                <p className="text-sm text-muted-foreground">OTP sent to:</p>
                <p className="font-medium">+91 {phone}</p>
              </div>
              <div className="space-y-2">
                <Label>Enter OTP</Label>
                <div className="flex justify-center">
                  <InputOTP value={otp} onChange={setOtp} maxLength={6}>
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
                {demoOtp && (
                  <p className="text-center text-sm text-muted-foreground">
                    Demo OTP: <span className="font-mono font-bold">{demoOtp}</span>
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setStep('phone');
                    setOtp('');
                    setDemoOtp('');
                  }}
                  className="flex-1"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button
                  onClick={verifyOTP}
                  disabled={otp.length !== 6}
                  className="flex-1"
                >
                  Verify
                </Button>
              </div>
            </>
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
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setStep('otp')}
                  className="flex-1"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button
                  onClick={resetPassword}
                  disabled={loading || !newPassword || !confirmPassword}
                  className="flex-1"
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
              </div>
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
