import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
import { resetPassword } from '@/integrations/firebase/auth';
import { dualSignIn } from '@/integrations/firebase/dualAuth';
import EmailVerificationDialog from '@/components/auth/EmailVerificationDialog';
import { Lock, Mail, HelpCircle } from 'lucide-react';

export default function FirebaseLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [verifyDialog, setVerifyDialog] = useState<{ open: boolean; attempt: number; email: string; password: string }>({ open: false, attempt: 0, email: '', password: '' });

  const handleLogin = async () => {
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) return toast.error('Please enter a valid email');
    if (password.length < 6) return toast.error('Password must be at least 6 characters');

    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { role } = await dualSignIn(cleanEmail, password);
      if (!role) {
        toast.error('Your role is pending assignment. Please contact support.');
        return;
      }

      toast.success('Login successful!');
      if (role === 'clerk') navigate('/clerk', { replace: true });
      else navigate('/advocate', { replace: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Login failed';
      if (msg === 'email-not-verified') {
        const cleanEmail = email.trim().toLowerCase();
        const key = `unverified_attempts_${cleanEmail}`;
        const prev = parseInt(localStorage.getItem(key) || '0', 10) || 0;
        const next = prev + 1;
        localStorage.setItem(key, String(next));
        setVerifyDialog({ open: true, attempt: next, email: cleanEmail, password });
      } else if (msg.includes('user-not-found') || msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        toast.error('Invalid email or password');
      } else if (msg.includes('too-many-requests')) {
        toast.error('Too many attempts. Try again later.');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
      return toast.error('Enter your email above first, then tap Forgot Password');
    }
    setResetLoading(true);
    try {
      await resetPassword(email.trim());
      toast.success('Password reset email sent. Check your inbox.');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Could not send reset email';
      toast.error(msg);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center px-5 py-8 page-transition">
      <div className="w-full max-w-[420px]">
        <Card className="w-full shadow-lg animate-scale-in">
          <CardHeader className="text-center pb-4 pt-8">
            <div className="mx-auto mb-5 select-none">
              <div className="w-[72px] h-[72px] bg-primary rounded-[22px] flex items-center justify-center shadow-md">
                <span className="text-primary-foreground text-2xl font-bold">AS</span>
              </div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Adv Sewa</CardTitle>
            <CardDescription className="text-sm mt-1">Login with your email</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pb-8">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-[13px]">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground/80 leading-relaxed">
                <Mail className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary/70" />
                Verification email inbox me na mile to Spam/Junk folder check karein.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-[13px]">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" onKeyDown={(e) => e.key === 'Enter' && handleLogin()} />
            </div>

            <Button onClick={handleLogin} disabled={loading} className="w-full">
              {loading ? 'Logging in...' : 'Login'}
            </Button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80">
              <Lock className="w-3 h-3 text-green-600" />
              <span>Secure Login</span>
            </div>

            <div className="flex items-center justify-between text-sm pt-1">
              <button onClick={handleForgot} disabled={resetLoading} className="text-primary hover:underline text-[13px] disabled:opacity-50">
                {resetLoading ? 'Sending...' : 'Forgot Password?'}
              </button>
              <Link to="/firebase-signup" className="text-primary hover:underline font-semibold text-[13px]">
                Sign Up
              </Link>
            </div>

            <p className="text-[11px] text-muted-foreground text-center pt-2">
              <Link to="/login" className="text-primary hover:underline">Use phone login instead</Link>
            </p>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 text-center pt-1">
              <HelpCircle className="w-3.5 h-3.5 flex-shrink-0" />
              Need help? Contact Adv Sewa Support.
            </p>
          </CardContent>
        </Card>
      </div>

      <EmailVerificationDialog
        open={verifyDialog.open}
        onOpenChange={(o) => setVerifyDialog((s) => ({ ...s, open: o }))}
        email={verifyDialog.email}
        password={verifyDialog.password}
        attempt={verifyDialog.attempt}
      />
    </div>
  );
}
