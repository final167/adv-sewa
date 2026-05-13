import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { KeyRound, Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { resetPassword } from '@/integrations/firebase/auth';

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ForgotPasswordDialog({
  open,
  onOpenChange,
}: ForgotPasswordDialogProps) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleReset = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      toast.error('Please enter a valid email address');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(cleanEmail);
      setSent(true);
      toast.success('Password reset email sent');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Could not send reset email';
      if (/user-not-found/i.test(msg)) {
        toast.error('No account found with this email');
      } else if (/too-many-requests/i.test(msg)) {
        toast.error('Too many attempts. Try again later.');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setEmail('');
    setSent(false);
    onOpenChange(false);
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
            We'll email you a link to reset your password
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {!sent ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="resetEmail">Email</Label>
                <Input
                  id="resetEmail"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleReset()}
                  autoComplete="email"
                />
              </div>
              <Button
                onClick={handleReset}
                disabled={loading || !email}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </Button>
            </>
          ) : (
            <div className="text-center space-y-4">
              <div className="w-16 h-16 mx-auto bg-primary/10 rounded-full flex items-center justify-center">
                <MailCheck className="w-8 h-8 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Reset link sent to <span className="font-medium">{email}</span>.
                Check your inbox (and spam folder) and follow the link to set a new password.
              </p>
              <Button
                onClick={handleClose}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                Close
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
