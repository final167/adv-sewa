import { useEffect, useRef, useState } from 'react';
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
import { Phone } from 'lucide-react';
import AdminLoginDialog from '@/components/auth/AdminLoginDialog';
import { dualSignIn } from '@/integrations/firebase/dualAuth';
import {
  isValidMobile,
  resolveLoginEmail,
} from '@/integrations/firebase/mobileAuth';

export default function FirebaseLogin() {
  const navigate = useNavigate();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const logoTapCount = useRef(0);
  const logoTapTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLogoTap = () => {
    if (logoTapTimeout.current) clearTimeout(logoTapTimeout.current);

    logoTapCount.current += 1;
    if (logoTapCount.current >= 3) {
      logoTapCount.current = 0;
      logoTapTimeout.current = null;
      setShowAdminLogin(true);
      return;
    }

    logoTapTimeout.current = setTimeout(() => {
      logoTapCount.current = 0;
      logoTapTimeout.current = null;
    }, 2000);
  };

  useEffect(() => () => {
    if (logoTapTimeout.current) clearTimeout(logoTapTimeout.current);
  }, []);

  const goToDashboard = (role: 'advocate' | 'clerk') => {
    if (role === 'clerk') navigate('/clerk', { replace: true });
    else navigate('/advocate', { replace: true });
  };

  const handleLogin = async () => {
    if (!isValidMobile(mobile)) return toast.error('Enter a valid 10-digit mobile number');
    if (password.length < 6) return toast.error('Password must be at least 6 characters');

    setLoading(true);
    try {
      // Resolve the account's internal login email from the mobile number,
      // then use the existing Firebase + Supabase authentication flow.
      const loginEmail = await resolveLoginEmail(mobile);
      // Returning users never see an OTP step; email-link verification is not
      // part of the mobile-first UX.
      const { role } = await dualSignIn(loginEmail, password, { demoOtpVerified: true });
      if (!role) {
        toast.error('Your role is pending assignment. Please contact support.');
        return;
      }
      toast.success('Login successful!');
      goToDashboard(role);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Login failed';
      if (
        msg.includes('user-not-found') ||
        msg.includes('wrong-password') ||
        msg.includes('invalid-credential') ||
        /invalid login credentials/i.test(msg)
      ) {
        toast.error('Invalid mobile number or password');
      } else if (msg.includes('too-many-requests')) {
        toast.error('Too many attempts. Try again later.');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center px-5 py-8 page-transition">
      <div className="w-full max-w-[420px]">
        <Card className="w-full shadow-lg animate-scale-in">
          <CardHeader className="text-center pb-4 pt-8">
            <div
              className="mx-auto mb-5 cursor-pointer select-none"
              role="button"
              tabIndex={0}
              aria-label="Adv Sewa"
              onClick={handleLogoTap}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  handleLogoTap();
                }
              }}
            >
              <div className="w-[72px] h-[72px] bg-primary rounded-[22px] flex items-center justify-center shadow-md">
                <span className="text-primary-foreground text-2xl font-bold">AS</span>
              </div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Adv Sewa</CardTitle>
            <CardDescription className="text-sm mt-1">Login with your mobile number</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pb-8">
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
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-[13px]">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              />
            </div>

            <Button onClick={handleLogin} disabled={loading} className="w-full">
              {loading ? 'Logging in...' : 'Login'}
            </Button>

            <div className="flex items-center justify-end text-sm pt-1">
              <Link to="/firebase-signup" className="text-primary hover:underline font-semibold text-[13px]">
                New user? Sign Up
              </Link>
            </div>

            <p className="text-[11px] text-muted-foreground text-center pt-2">
              Forgot password? Contact Adv Sewa support for help.
            </p>
          </CardContent>
        </Card>
      </div>
      <AdminLoginDialog open={showAdminLogin} onOpenChange={setShowAdminLogin} />
    </div>
  );
}
