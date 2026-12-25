import { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { User, Briefcase, ArrowLeft, Phone } from 'lucide-react';
// ⚠️ DEMO / TEST ONLY
import DemoOtpDialog from '@/components/auth/DemoOtpDialog';
import { type FirebaseUserRole } from '@/integrations/firebase/userProfile';
import { dualSignUp, dualSignIn } from '@/integrations/firebase/dualAuth';
import { normalizeReferralCode } from '@/lib/referral';
import { isValidMobile, mobileToLoginEmail, normalizeMobile } from '@/integrations/firebase/mobileAuth';

export default function FirebaseSignup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [inviteCode, setInviteCode] = useState(() => {
    const fromLink = normalizeReferralCode(searchParams.get('ref'));
    if (fromLink) {
      try { localStorage.setItem('adv_sewa_ref', fromLink); } catch { /* ignore */ }
      return fromLink;
    }
    try { return normalizeReferralCode(localStorage.getItem('adv_sewa_ref')); } catch { return ''; }
  });
  // mobile -> (demo OTP) -> password
  const [step, setStep] = useState<'mobile' | 'password'>('mobile');
  const [mobile, setMobile] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<FirebaseUserRole>('advocate');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  // ⚠️ DEMO / TEST ONLY
  const [showOtp, setShowOtp] = useState(false);

  const mobileValid = isValidMobile(mobile);
  const nameValid = fullName.trim().length >= 3;
  const isFormValid = mobileValid && nameValid && password.length >= 6 && password === confirm;

  const handleContinue = () => {
    if (!nameValid) return toast.error('Enter your full name (min 3 characters)');
    if (!mobileValid) return toast.error('Enter a valid 10-digit mobile number');
    setShowOtp(true);
  };

  // ⚠️ DEMO / TEST ONLY: demo OTP verification unlocks the password step.
  const handleOtpVerified = () => {
    setShowOtp(false);
    setStep('password');
    toast.success('Mobile number verified');
  };

  const goToDashboard = (r: 'advocate' | 'clerk' | null) => {
    if (r === 'clerk') navigate('/clerk', { replace: true });
    else navigate('/advocate', { replace: true });
  };

  const handleSignup = async () => {
    if (!nameValid) return toast.error('Enter your full name (min 3 characters)');
    if (!mobileValid) return toast.error('Enter a valid 10-digit mobile number');
    if (password.length < 6) return toast.error('Password must be at least 6 characters');
    if (password !== confirm) return toast.error('Passwords do not match');

    const phone = normalizeMobile(mobile);
    const loginEmail = mobileToLoginEmail(phone);

    setLoading(true);
    try {
      await dualSignUp({
        fullName: fullName.trim(),
        email: loginEmail,
        password,
        phone,
        role,
        skipEmailVerification: true,
        referredBy: inviteCode,
      });
      // Sign the new user straight in and route by role.
      const { role: resolvedRole } = await dualSignIn(loginEmail, password, {
        demoOtpVerified: true,
      });
      toast.success('Account created successfully!');
      try { localStorage.removeItem('adv_sewa_ref'); } catch { /* ignore */ }
      goToDashboard(resolvedRole ?? role);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Signup failed';
      if (msg.includes('email-already-in-use') || /already/i.test(msg)) {
        toast.error('This mobile number is already registered. Please login.');
      } else if (msg.includes('weak-password')) {
        toast.error('Password is too weak');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] w-full overflow-y-auto overscroll-contain page-transition"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      <div className="flex flex-col items-center px-5 pt-6 pb-[max(8rem,calc(env(safe-area-inset-bottom)+6rem))]">
        <div className="w-full max-w-[420px] mx-auto">
          <Card className="w-full shadow-lg animate-scale-in">
            <CardHeader className="text-center pb-4 pt-6">
              <div className="mx-auto mb-4 select-none">
                <div className="w-[60px] h-[60px] bg-primary rounded-[20px] flex items-center justify-center shadow-md">
                  <span className="text-primary-foreground text-xl font-bold">AS</span>
                </div>
              </div>
              <CardTitle className="text-2xl font-bold tracking-tight">Create Account</CardTitle>
              <CardDescription className="text-sm mt-1">
                {step === 'mobile'
                  ? 'Enter your details to continue'
                  : 'Create your password'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pb-6">
              {step === 'mobile' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="fullName" className="text-[13px]">Full Name</Label>
                    <div className="relative">
                      <User className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        id="fullName"
                        type="text"
                        autoComplete="name"
                        maxLength={100}
                        className="pl-9"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        onKeyDown={(e) => e.key === 'Enter' && handleContinue()}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mobile" className="text-[13px]">Mobile Number</Label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        id="mobile"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        maxLength={10}
                        className="pl-9"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        onKeyDown={(e) => e.key === 'Enter' && handleContinue()}
                      />
                    </div>
                  </div>

                  <Button
                    onClick={handleContinue}
                    disabled={!mobileValid || !nameValid}
                    className="w-full rounded-full h-11 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-transform shadow-md disabled:opacity-60"
                  >
                    Continue
                  </Button>

                  <p className="text-[12px] text-muted-foreground text-center pt-2">
                    Already have an account?{' '}
                    <Link to="/firebase-login" className="text-primary hover:underline font-semibold">Login</Link>
                  </p>
                </>
              )}

              {step === 'password' && (
                <>
                  <div className="space-y-2">
                    <Label className="text-[13px]">Mobile Number</Label>
                    <Input value={normalizeMobile(mobile)} readOnly disabled />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[13px]">I am a</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRole('advocate')}
                        className={`p-3 rounded-[16px] flex items-center gap-2 text-left active:scale-[0.97] transition-all ${role === 'advocate' ? 'bg-primary/10 ring-2 ring-primary' : 'bg-accent/50 hover:bg-accent'}`}
                      >
                        <User className="w-5 h-5 text-primary flex-shrink-0" />
                        <span className="font-semibold text-[14px]">Advocate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRole('clerk')}
                        className={`p-3 rounded-[16px] flex items-center gap-2 text-left active:scale-[0.97] transition-all ${role === 'clerk' ? 'bg-primary/10 ring-2 ring-primary' : 'bg-accent/50 hover:bg-accent'}`}
                      >
                        <Briefcase className="w-5 h-5 text-primary flex-shrink-0" />
                        <span className="font-semibold text-[14px]">Clerk</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="inviteCode" className="text-[13px]">Invite code (optional)</Label>
                    <Input id="inviteCode" value={inviteCode} onChange={(e) => setInviteCode(normalizeReferralCode(e.target.value))} placeholder="e.g. ADV1A2B3" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-[13px]">Create Password</Label>
                    <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm" className="text-[13px]">Confirm Password</Label>
                    <Input
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      onKeyDown={(e) => e.key === 'Enter' && isFormValid && handleSignup()}
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button
                      variant="outline"
                      onClick={() => setStep('mobile')}
                      className="flex-1 rounded-full h-11 text-sm font-medium"
                    >
                      <ArrowLeft className="w-4 h-4 mr-2" /> Back
                    </Button>
                    <Button
                      onClick={handleSignup}
                      disabled={loading || !isFormValid}
                      className="flex-1 rounded-full h-11 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-transform shadow-md disabled:opacity-60"
                    >
                      {loading ? 'Creating...' : 'Sign Up'}
                    </Button>
                  </div>

                  <p className="text-[12px] text-muted-foreground text-center pt-2 pb-2">
                    Already have an account?{' '}
                    <Link to="/firebase-login" className="text-primary hover:underline font-semibold">Login</Link>
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ⚠️ DEMO / TEST ONLY */}
      <DemoOtpDialog
        open={showOtp}
        onOpenChange={setShowOtp}
        identifier={normalizeMobile(mobile)}
        onVerified={handleOtpVerified}
      />
    </div>
  );
}
