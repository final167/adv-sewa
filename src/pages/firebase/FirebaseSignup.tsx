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
import { toast } from 'sonner';
import { User, Briefcase, ArrowLeft } from 'lucide-react';
import { signUpWithEmail } from '@/integrations/firebase/auth';
import { createUserProfile, type FirebaseUserRole } from '@/integrations/firebase/userProfile';
import { signOutFirebase } from '@/integrations/firebase/auth';

export default function FirebaseSignup() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'role' | 'form'>('role');
  const [role, setRole] = useState<FirebaseUserRole | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async () => {
    if (!role) return toast.error('Please select a role');
    if (!fullName.trim()) return toast.error('Please enter your full name');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) return toast.error('Please enter a valid email');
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
      // Sign out so user must verify email before logging in
      await signOutFirebase();
      toast.success('Account created. Please verify your email before logging in.');
      navigate('/firebase-login', { replace: true });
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
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center px-5 py-6 page-transition overflow-y-auto">
      <div className="w-full max-w-[420px] my-auto">
        <Card className="w-full shadow-lg animate-scale-in flex flex-col max-h-[calc(100dvh-3rem)]">
          <CardHeader className="text-center pb-4 pt-6 flex-shrink-0">
            <div className="mx-auto mb-4 select-none">
              <div className="w-[60px] h-[60px] bg-primary rounded-[20px] flex items-center justify-center shadow-md">
                <span className="text-primary-foreground text-xl font-bold">AS</span>
              </div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Create Account</CardTitle>
            <CardDescription className="text-sm mt-1">
              {step === 'role' ? 'Select your role to continue' : `Sign up as ${role === 'advocate' ? 'Advocate' : 'Clerk'}`}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pb-6 overflow-y-auto">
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
                  <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-[13px]">Email</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-[13px]">Password</Label>
                  <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm" className="text-[13px]">Confirm Password</Label>
                  <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Re-enter password" onKeyDown={(e) => e.key === 'Enter' && handleSignup()} />
                </div>

                <div className="flex gap-3 pt-2">
                  <Button variant="outline" onClick={() => setStep('role')} className="flex-1 rounded-full h-11 text-sm font-medium">
                    <ArrowLeft className="w-4 h-4 mr-2" /> Back
                  </Button>
                  <Button onClick={handleSignup} disabled={loading} className="flex-1 rounded-full h-11 text-sm font-medium active:scale-[0.97] transition-transform">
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
  );
}
