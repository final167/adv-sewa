import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import AdminLoginDialog from '@/components/auth/AdminLoginDialog';
import ForgotPasswordDialog from '@/components/auth/ForgotPasswordDialog';
import SignupDialog from '@/components/auth/SignupDialog';
import EmailVerificationDialog from '@/components/auth/EmailVerificationDialog';
import { User, Briefcase, ArrowLeft, ExternalLink, Lock, Mail, HelpCircle } from 'lucide-react';
import { dualSignIn, dualSignOut } from '@/integrations/firebase/dualAuth';

type UserRole = 'advocate' | 'clerk';
type LoginStep = 'role' | 'credentials';

const PRIVACY_POLICY_URL = 'https://sites.google.com/view/advsewaprivacypolicy/home';

export default function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<LoginStep>('role');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoTapCount, setLogoTapCount] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const [verifyDialog, setVerifyDialog] = useState<{ open: boolean; attempt: number; email: string; password: string }>({ open: false, attempt: 0, email: '', password: '' });

  const handleLogoTap = () => {
    const newCount = logoTapCount + 1;
    setLogoTapCount(newCount);
    if (newCount >= 3) {
      setShowAdminLogin(true);
      setLogoTapCount(0);
    }
    setTimeout(() => setLogoTapCount(0), 2000);
  };

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    setStep('credentials');
  };

  const handleLogin = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (!password || password.length < 6) {
      toast.error('Please enter your password (minimum 6 characters)');
      return;
    }
    if (!selectedRole) {
      toast.error('Please select a role');
      return;
    }

    setLoading(true);
    try {
      const { role } = await dualSignIn(cleanEmail, password);

      if (role && role !== selectedRole) {
        await dualSignOut();
        toast.error(`You are not registered as ${selectedRole === 'advocate' ? 'an Advocate' : 'a Clerk'}`);
        return;
      }

      toast.success('Login successful!');
      if (selectedRole === 'advocate') {
        navigate('/advocate', { replace: true });
      } else {
        navigate('/clerk', { replace: true });
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Login failed';
      if (msg === 'email-not-verified') {
        const key = `unverified_attempts_${cleanEmail}`;
        const prev = parseInt(localStorage.getItem(key) || '0', 10) || 0;
        const next = prev + 1;
        localStorage.setItem(key, String(next));
        setVerifyDialog({ open: true, attempt: next, email: cleanEmail, password });
      } else if (/invalid-credential|user-not-found|wrong-password/i.test(msg)) {
        toast.error('Invalid email or password');
      } else if (/too-many-requests/i.test(msg)) {
        toast.error('Too many attempts. Try again later.');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setStep('role');
    setSelectedRole(null);
    setEmail('');
    setPassword('');
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center px-5 py-8 page-transition">
      <div className="w-full max-w-[420px]">
        <Card className="w-full shadow-lg animate-scale-in">
          <CardHeader className="text-center pb-4 pt-8">
            <div 
              className="mx-auto mb-5 cursor-pointer select-none"
              onClick={handleLogoTap}
            >
              <div className="w-[72px] h-[72px] bg-primary rounded-[22px] flex items-center justify-center shadow-md">
                <span className="text-primary-foreground text-2xl font-bold">AS</span>
              </div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Adv Sewa</CardTitle>
            <CardDescription className="text-sm mt-1">
              {step === 'role' && 'Select your role to continue'}
              {step === 'credentials' && `Login as ${selectedRole === 'advocate' ? 'Advocate' : 'Clerk'}`}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pb-8">
            {step === 'role' && (
              <div className="space-y-3">
                <button
                  onClick={() => handleRoleSelect('advocate')}
                  className="w-full p-4 rounded-[16px] bg-accent/50 hover:bg-accent transition-all flex items-center gap-4 text-left active:scale-[0.97]"
                >
                  <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                    <User className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[15px]">Advocate Login</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Create court work requests
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => handleRoleSelect('clerk')}
                  className="w-full p-4 rounded-[16px] bg-accent/50 hover:bg-accent transition-all flex items-center gap-4 text-left active:scale-[0.97]"
                >
                  <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                    <Briefcase className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[15px]">Clerk Login</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Complete tasks & upload proofs
                    </p>
                  </div>
                </button>

                <div className="pt-3 text-center">
                  <a 
                    href={PRIVACY_POLICY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Privacy & Policy
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}

            {step === 'credentials' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-[13px]">Email</Label>
                  <Input
                    id="email"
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
                  <Label htmlFor="password" className="text-[13px]">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                    autoComplete="current-password"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <Button variant="outline" onClick={goBack} className="flex-1">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back
                  </Button>
                  <Button 
                    onClick={handleLogin} 
                    disabled={loading || !email || password.length < 6}
                    className="flex-1"
                  >
                    {loading ? 'Logging in...' : 'Login'}
                  </Button>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80">
                  <Lock className="w-3 h-3 text-green-600" />
                  <span>Secure Login</span>
                </div>

                <div className="flex items-center justify-between text-sm pt-1">
                  <button
                    onClick={() => setShowForgotPassword(true)}
                    className="text-primary hover:underline text-[13px]"
                  >
                    Forgot Password?
                  </button>
                  <button
                    onClick={() => setShowSignup(true)}
                    className="text-primary hover:underline font-semibold text-[13px]"
                  >
                    Sign Up
                  </button>
                </div>

                <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/80 text-center pt-1">
                  <HelpCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  Need help? Contact Adv Sewa Support.
                </p>

                <p className="text-[11px] text-muted-foreground text-center leading-relaxed pt-1">
                  By continuing, you agree to our{' '}
                  <a href="https://docs.google.com/document/d/1AcpJt7oMSUI691p_M4HInITXduthtHy6QVaEPI0WLz4/view" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Terms &amp; Conditions</a>
                  {' '}and{' '}
                  <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Privacy Policy</a>.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <AdminLoginDialog 
        open={showAdminLogin} 
        onOpenChange={setShowAdminLogin} 
      />

      <ForgotPasswordDialog
        open={showForgotPassword}
        onOpenChange={setShowForgotPassword}
      />

      {selectedRole && (
        <SignupDialog
          open={showSignup}
          onOpenChange={setShowSignup}
          role={selectedRole}
        />
      )}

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