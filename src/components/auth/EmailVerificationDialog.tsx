import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Mail, Phone, RefreshCw, Headphones, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { resendVerificationEmail } from '@/integrations/firebase/resendVerification';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  password: string;
  attempt: number; // 1 = first popup, >=2 = stronger popup with Call Support
}

const COOLDOWN_SECONDS = 45;

export default function EmailVerificationDialog({ open, onOpenChange, email, password, attempt }: Props) {
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const isAdvanced = attempt >= 2;

  const { data: carePhone } = useQuery({
    queryKey: ['customer-care-phone'],
    enabled: open && isAdvanced,
    queryFn: async () => {
      const { data } = await supabase
        .from('payment_settings')
        .select('setting_value')
        .eq('setting_key', 'customer_care_phone')
        .maybeSingle();
      return data?.setting_value || '';
    },
  });

  useEffect(() => {
    if (!open) return;
    setCooldown(0);
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      await resendVerificationEmail(email, password);
      toast.success('Verification email sent successfully. Please check Inbox, Spam, Promotions and All Mail.');
      setCooldown(COOLDOWN_SECONDS);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not resend email';
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  const handleCall = () => {
    if (!carePhone) return;
    window.location.href = `tel:+91${carePhone}`;
  };

  const steps = [
    'Open the Gmail app on your phone.',
    'Tap the three-line menu (☰) in the top-left corner.',
    'Scroll down and open the "Spam" folder.',
    'Look for the latest email sent by Adv Sewa.',
    'Open the email.',
    'Tap the verification link inside the email.',
    'Your account will be verified automatically.',
    'Return to the Adv Sewa app and login again.',
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[400px] p-0 gap-0 overflow-hidden">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              {isAdvanced ? <AlertCircle className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
            </div>
            <div>
              <DialogHeader className="space-y-0.5">
                <DialogTitle className="text-white text-base font-semibold">
                  {isAdvanced ? 'Email Verification Still Pending' : 'Email Verification Required'}
                </DialogTitle>
                <DialogDescription className="text-blue-50 text-xs">
                  {isAdvanced ? 'We noticed your email is still not verified.' : 'Your account has not been verified yet.'}
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>
        </div>

        <div className="max-h-[55vh] overflow-y-auto px-5 py-4 space-y-4">
          <p className="text-sm font-medium">Please follow these steps carefully:</p>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[13px] leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-[11px] font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="text-foreground/80">{s}</span>
              </li>
            ))}
          </ol>

          <div className="rounded-lg bg-muted/60 p-3 text-[12px] text-muted-foreground">
            <p className="font-medium text-foreground mb-1">If the email is not in Spam, also check:</p>
            <ul className="space-y-0.5 pl-4 list-disc">
              <li>Inbox</li>
              <li>Promotions</li>
              <li>All Mail</li>
            </ul>
          </div>

          {isAdvanced && carePhone && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
              <div className="flex items-center gap-2 text-blue-700 font-medium text-sm mb-1">
                <Headphones className="w-4 h-4" />
                Need Help?
              </div>
              <p className="text-[12px] text-blue-900/80">Please contact customer support: <span className="font-semibold">+91 {carePhone}</span></p>
            </div>
          )}

          {!isAdvanced && (
            <p className="text-[12px] text-muted-foreground italic">
              Note: You cannot access Adv Sewa until email verification is completed.
            </p>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-muted/30 flex-col sm:flex-col gap-2">
          <Button
            onClick={handleResend}
            disabled={cooldown > 0 || resending}
            className="w-full"
            variant="default"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${resending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend Verification Email'}
          </Button>
          {isAdvanced && carePhone && (
            <Button onClick={handleCall} variant="outline" className="w-full">
              <Phone className="w-4 h-4 mr-2" />
              Call Support
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)} variant="ghost" className="w-full">
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
