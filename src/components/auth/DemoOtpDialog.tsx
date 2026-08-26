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
import { DEMO_OTP_LENGTH, requestDemoOtp, verifyDemoOtp } from '@/integrations/firebase/demoOtp';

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
  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>('idle');
  const attempted = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // DEMO: auto-fill + auto-focus as soon as the OTP screen opens.
  useEffect(() => {
    if (!open) return;
    attempted.current = null;
    setStatus('idle');
    setOtp(requestDemoOtp());
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [open]);

  const runVerify = async (code: string) => {
    if (attempted.current === code) return;
    attempted.current = code;

    if (!verifyDemoOtp(code)) {
      setStatus('error');
      toast.error('Invalid OTP. Please try again.');
      return;
    }
    setStatus('verifying');
    try {
      await onVerified();
      setStatus('verified');
    } catch (e) {
      setStatus('error');
      throw e;
    }
  };

  // Auto-verify as soon as a complete OTP is present (no Verify press needed).
  useEffect(() => {
    if (!open) return;
    if (otp.length !== DEMO_OTP_LENGTH) return;
    if (status === 'verifying' || status === 'verified') return;
    void runVerify(otp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp, open]);

  const handleResend = () => {
    // DEMO: no SMS is sent, just resets the demo OTP state.
    attempted.current = null;
    setStatus('idle');
    setOtp('');
    setTimeout(() => {
      setOtp(requestDemoOtp());
      inputRef.current?.focus();
    }, 300);
    toast.success('OTP sent again');
  };

  const busy = loading || status === 'verifying' || status === 'verified';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-[20px]">
        <DialogHeader className="items-center text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-primary" />
          </div>
          <DialogTitle className="text-lg">OTP Verification</DialogTitle>
          <DialogDescription className="text-[13px]">
            {identifier ? <>Verifying <span className="font-medium text-foreground">{identifier}</span></> : 'Verifying your mobile number'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Input
            ref={inputRef}
            type="password"
            value={otp}
            onChange={(e) => {
              setStatus('idle');
              setOtp(e.target.value.replace(/\D/g, '').slice(0, DEMO_OTP_LENGTH));
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={DEMO_OTP_LENGTH}
            placeholder="••••••"
            aria-label="OTP"
            disabled={busy}
            className="text-center text-xl tracking-[0.5em] font-semibold h-12"
          />

          <p
            className={`text-center text-[13px] font-medium min-h-[20px] ${
              status === 'error' ? 'text-destructive' : 'text-muted-foreground'
            }`}
            aria-live="polite"
          >
            {busy && status !== 'verified' && 'Verifying...'}
            {status === 'verified' && <span className="text-primary">Verified ✓</span>}
            {status === 'error' && 'Invalid OTP. Please re-enter.'}
          </p>

          <button
            type="button"
            onClick={handleResend}
            disabled={busy}
            className="w-full flex items-center justify-center gap-1.5 text-[12.5px] text-primary hover:underline disabled:opacity-50"
          >
            <RotateCw className="w-3.5 h-3.5" /> Resend OTP
          </button>
        </div>

      </DialogContent>
    </Dialog>
  );
}
