import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { sendEmailVerification } from 'firebase/auth';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { User, Briefcase, ArrowLeft, Info, Mail, CheckCircle2, X, Lock, HelpCircle } from 'lucide-react';
import { signUpWithEmail, signOutFirebase } from '@/integrations/firebase/auth';
import { createUserProfile, type FirebaseUserRole } from '@/integrations/firebase/userProfile';

export default function FirebaseSignup() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'role' | 'form'>('role');
  const [role, setRole] = useState<FirebaseUserRole | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const isEmailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  const isFormValid =
    !!role &&
    fullName.trim().length >= 2 &&
    isEmailValid &&
    password.length >= 6 &&
    password === confirm;

  const handleSignup = async () => {
    if (!role) return toast.error('Please select a role');
    if (!fullName.trim()) return toast.error('Please enter your full name');
    if (!isEmailValid) return toast.error('Please enter a valid email');
    if (password.length < 6) return toast.error('Password must be at least 6 characters');
    if (password !== confirm) return toast.error('Passwords do not match');

    setLoading(true);
    try {
      const user = await signUpWithEmail(email.trim(), password, fullName.trim());
      await createUserProfile({
        uid: user.uid,
        fullName: fullName.trim(),
        email: email.trim(),
        role,
      });
      try {
        await sendEmailVerification(user);
      } catch {
        /* non-fatal */
      }
      await signOutFirebase();
      setShowSuccess(true);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Signup failed';
      if (msg.includes('email-already-in-use')) toast.error('Email already in use');
      else if (msg.includes('weak-password')) toast.error('Password is too weak');
      else if (msg.includes('invalid-email')) toast.error('Invalid email address');
      else toast.error(msg);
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
                {step === 'role'
                  ? 'Select your role to continue'
                  : `Sign up as ${role === 'advocate' ? 'Advocate' : 'Clerk'}`}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pb-6">
              {step === 'role' && (
                <div className="space-y-3">
                  <button
                    onClick={() => { setRole('advocate'); setStep('form'); }}
                    className="w-full p-4 rounded-[16px] bg-accent/50 hover:bg-accent transition-all flex items-center gap-4 text-left active:scale-[0.97]"
                  >
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                      <User className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[15px]">Advocate</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Create court work requests</p>
                    </div>
                  </button>

                  <button
                    onClick={() => { setRole('clerk'); setStep('form'); }}
                    className="w-full p-4 rounded-[16px] bg-accent/50 hover:bg-accent transition-all flex items-center gap-4 text-left active:scale-[0.97]"
                  >
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                      <Briefcase className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[15px]">Clerk</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">Complete tasks & upload proofs</p>
                    </div>
                  </button>

                  <div className="pt-3 text-center text-[13px]">
                    Already have an account?{' '}
                    <Link to="/firebase-login" className="text-primary hover:underline font-semibold">Login</Link>
                  </div>
                </div>
              )}

              {step === 'form' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="fullName" className="text-[13px]">Full Name</Label>
                    <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" autoComplete="name" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-[13px]">Email</Label>
                    <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                    <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground/80 leading-relaxed">
                      <Mail className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary/70" />
                      Verification email inbox me na mile to Spam/Junk folder check karein.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-[13px]">Password</Label>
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

                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 pt-1">
                    <Lock className="w-3 h-3 text-green-600" />
                    <span>Secure Login</span>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button
                      variant="outline"
                      onClick={() => setStep('role')}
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

                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 text-center pt-1">
                    <HelpCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    Need help? Contact Adv Sewa Support.
                  </p>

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

      {/* Success Modal */}
      <Dialog open={showSuccess} onOpenChange={setShowSuccess}>
        <DialogContent className="max-w-[92vw] sm:max-w-md rounded-[20px] p-0 overflow-hidden">
          <div className="px-6 pt-7 pb-5 text-center">
            <div className="mx-auto mb-3 w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-green-600" />
            </div>
            <DialogHeader className="space-y-1">
              <DialogTitle className="text-xl font-bold text-center">Account Created</DialogTitle>
              <DialogDescription className="text-center text-[13.5px]">
                Verification email sent to <span className="font-semibold text-foreground">{email.trim()}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="px-5 pb-5 space-y-3">
            <Button
              onClick={() => {
                setShowSuccess(false);
                navigate('/firebase-login', { replace: true });
              }}
              className="w-full rounded-full h-11 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md"
            >
              Go to Login
            </Button>

            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="w-full flex items-center gap-3 rounded-[14px] border border-blue-200 bg-blue-50 hover:bg-blue-100 active:scale-[0.98] transition-all px-4 py-3 text-left"
            >
              <div className="w-9 h-9 rounded-full bg-blue-500/15 flex items-center justify-center flex-shrink-0">
                <Info className="w-4.5 h-4.5 text-blue-600" />
              </div>
              <span className="text-[13px] font-medium text-blue-800 leading-snug">
                Didn't receive the verification email? Click here
              </span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Help Modal */}
      <Dialog open={showHelp} onOpenChange={setShowHelp}>
        <DialogContent className="max-w-[92vw] sm:max-w-md rounded-[20px] p-0 overflow-hidden gap-0">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 px-5 py-4 text-white relative">
            <div className="flex items-center gap-3 pr-8">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5">
                <DialogTitle className="text-white text-base">Email Verification Help</DialogTitle>
                <DialogDescription className="text-white/85 text-[12px]">
                  Find and confirm your verification email
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              onClick={() => setShowHelp(false)}
              aria-label="Close"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition-all flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
            <p className="text-[13px] text-foreground leading-relaxed">
              After creating your account, a verification email has been sent to your Gmail account.
            </p>
            <ol className="space-y-2.5">
              {[
                'Open your Gmail app or Gmail website.',
                'Check your Inbox for the verification email.',
                'If you cannot find the email, tap the three lines (☰) on the top-left side and open the Spam folder.',
                'Open the verification email and click the verification link.',
                'Return to the app and login using the same Gmail and password created during signup.',
              ].map((s, i) => (
                <li key={i} className="flex gap-3 text-[13px] leading-relaxed">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-[12px] font-semibold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="text-foreground">{s}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="px-5 pb-5 pt-1">
            <Button
              onClick={() => setShowHelp(false)}
              className="w-full rounded-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
