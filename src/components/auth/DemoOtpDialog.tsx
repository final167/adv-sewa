// ⚠️ DEMO / TEST ONLY ⚠️
// Demo OTP dialog: shows a 6-digit input pre-filled with the fixed demo OTP.
// This is NOT a real SMS OTP. Replace with a real phone-OTP UI later.

import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ShieldCheck, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { DEMO_OTP_CODE, DEMO_OTP_LENGTH, requestDemoOtp, verifyDemoOtp } from '@/integrations/firebase/demoOtp';

interface DemoOtpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shown as context, e.g. the user's email */
  identifier?: string;
  loading?: boolean;
  onVerified: () => void | Promise<void>;
}

export default function DemoOtpDialog({
  open,
  onOpenChange,
  identifier,
  loading = false,
  onVerified,
}: DemoOtpDialogProps) {
  const [otp, setOtp] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // DEMO: auto-fill + auto-focus as soon as the OTP screen opens.
  useEffect(() => {
    if (!open) return;
    setOtp(requestDemoOtp());
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [open]);

  const handleVerify = async () => {
    if (!verifyDemoOtp(otp)) {
      toast.error('Invalid OTP. Please try again.');
      return;
    }
    await onVerified();
  };

  const handleResend = () => {
    // DEMO: no SMS is sent, just resets the demo OTP state.
    setOtp('');
    setTimeout(() => {
      setOtp(requestDemoOtp());
      inputRef.current?.focus();
    }, 300);
    toast.success('Demo OTP refilled (no SMS sent)');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-[20px]">
        <DialogHeader className="items-center text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-primary" />
          </div>
          <DialogTitle className="text-lg">Demo OTP Verification</DialogTitle>
          <DialogDescription className="text-[13px]">
            {identifier ? <>Verifying <span className="font-medium text-foreground">{identifier}</span></> : 'Enter the OTP to continue'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Input
            ref={inputRef}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, DEMO_OTP_LENGTH))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={DEMO_OTP_LENGTH}
            placeholder="000000"
            aria-label="Demo OTP"
            className="text-center text-xl tracking-[0.5em] font-semibold h-12"
            onKeyDown={(e) => e.key === 'Enter' && !loading && handleVerify()}
          />

          <div className="rounded-[12px] bg-amber-50 border border-amber-200 px-3 py-2 text-center">
            <p className="text-[12.5px] font-semibold text-amber-800">Demo OTP: {DEMO_OTP_CODE}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">Test mode only — no real SMS is sent.</p>
          </div>

          <Button
            onClick={handleVerify}
            disabled={loading || otp.length !== DEMO_OTP_LENGTH}
            className="w-full rounded-full h-11 font-semibold"
          >
            {loading ? 'Verifying...' : 'Verify'}
          </Button>

          <button
            type="button"
            onClick={handleResend}
            disabled={loading}
            className="w-full flex items-center justify-center gap-1.5 text-[12.5px] text-primary hover:underline disabled:opacity-50"
          >
            <RotateCw className="w-3.5 h-3.5" /> Resend OTP
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
