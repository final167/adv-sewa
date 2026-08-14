import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { CheckCircle2, User, Briefcase, Loader2, MailCheck, Lock, Mail, HelpCircle } from 'lucide-react';
import { dualSignUp } from '@/integrations/firebase/dualAuth';

type SignupStep = 'details' | 'success';
type UserRole = 'advocate' | 'clerk';

interface SignupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
}

const PRIVACY_POLICY_URL = 'https://sites.google.com/view/advsewaprivacypolicy/home';

export default function SignupDialog({ open, onOpenChange, role }: SignupDialogProps) {
  const [step, setStep] = useState<SignupStep>('details');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);

  const roleLabel = role === 'advocate' ? 'Advocate' : 'Clerk';
  const RoleIcon = role === 'advocate' ? User : Briefcase;

  const validateDetails = () => {
    if (!fullName.trim() || fullName.trim().length < 3) {
      toast.error('Please enter your full name (min 3 characters)');
      return false;
    }
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error('Please enter a valid email address');
      return false;
    }
    if (!phone || phone.length !== 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return false;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return false;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return false;
    }
    if (!agreedToPolicy) {
      toast.error('Please agree to the Privacy & Policy');
      return false;
    }
    return true;
  };

  const handleSignup = async () => {
    if (!validateDetails()) return;
    setLoading(true);
    try {
      await dualSignUp({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phone,
        role,
      });
      setStep('success');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Signup failed';
      if (/email-already-in-use|already registered/i.test(msg)) {
        toast.error('This email is already registered. Please login instead.');
      } else if (/weak-password/i.test(msg)) {
        toast.error('Password is too weak');
      } else if (/invalid-email/i.test(msg)) {
        toast.error('Invalid email address');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('details');
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setAgreedToPolicy(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md animate-scale-in">
        <DialogHeader>
          <div className="mx-auto mb-2">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
              <RoleIcon className="w-6 h-6 text-primary" />
            </div>
          </div>
          <DialogTitle className="text-center">{roleLabel} Sign Up</DialogTitle>
          <DialogDescription className="text-center">
            {step === 'details' && 'Create your account to get started'}
            {step === 'success' && 'Verify your email to continue'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {step === 'details' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name *</Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={100}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="signupEmail">Email *</Label>
                <Input
                  id="signupEmail"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
                <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground/80 leading-relaxed">
                  <Mail className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary/70" />
                  Verification email inbox me na mile to Spam/Junk folder check karein.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="signupPhone">Mobile Number *</Label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-muted rounded-md border">
                    <span className="text-sm text-muted-foreground">+91</span>
                  </div>
                  <Input
                    id="signupPhone"
                    type="tel"
                    placeholder="Contact number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    maxLength={10}
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="signupPassword">Create Password *</Label>
                <Input
                  id="signupPassword"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password *</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 pt-1">
                <Lock className="w-3 h-3 text-green-600" />
                <span>Secure Login</span>
              </div>

              <div className="flex items-start space-x-2 py-2">
                <Checkbox
                  id="privacy-policy"
                  checked={agreedToPolicy}
                  onCheckedChange={(checked) => setAgreedToPolicy(checked === true)}
                />
                <div className="grid gap-1 leading-none">
                  <label
                    htmlFor="privacy-policy"
                    className="text-[12px] text-muted-foreground leading-relaxed cursor-pointer"
                  >
                    I agree to the{' '}
                    <a
                      href="https://docs.google.com/document/d/1AcpJt7oMSUI691p_M4HInITXduthtHy6QVaEPI0WLz4/view"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Terms &amp; Conditions
                    </a>
                    {' '}and{' '}
                    <a
                      href={PRIVACY_POLICY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Privacy Policy
                    </a>
                    {' '}*
                  </label>
                </div>
              </div>

              <Button
                onClick={handleSignup}
                disabled={loading || !agreedToPolicy}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  'Create Account'
                )}
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 text-center pt-1">
                <HelpCircle className="w-3.5 h-3.5 flex-shrink-0" />
                Need help? Contact Adv Sewa Support.
              </p>
            </>
          )}

          {step === 'success' && (
            <div className="text-center space-y-4 py-4">
              <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-lg">Account Created!</h3>
                <div className="flex items-center justify-center gap-2 text-primary">
                  <MailCheck className="w-4 h-4" />
                  <span className="text-sm font-medium">Verification email sent</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Please verify your email <span className="font-medium">{email}</span> before logging in.
                  Check your inbox (and spam folder) for the verification link.
                </p>
              </div>
              <Button
                onClick={handleClose}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                Go to Login
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
