import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import AdminLoginDialog from '@/components/auth/AdminLoginDialog';
import ForgotPasswordDialog from '@/components/auth/ForgotPasswordDialog';
import SignupDialog from '@/components/auth/SignupDialog';
import { User, Briefcase, ArrowLeft, ExternalLink } from 'lucide-react';

type UserRole = 'advocate' | 'clerk';
type LoginStep = 'role' | 'credentials';

const PRIVACY_POLICY_URL = 'https://sites.google.com/view/advsewaprivacypolicy/home';

export default function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<LoginStep>('role');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoTapCount, setLogoTapCount] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showSignup, setShowSignup] = useState(false);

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
    if (!phone || phone.length !== 10) {
      toast.error('Please enter a valid 10-digit phone number');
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
      const email = `${phone}@advsewa.app`;
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (signInError) {
        if (signInError.message?.includes('Invalid login credentials')) {
          toast.error('Invalid phone number or password');
        } else {
          throw signInError;
        }
        return;
      }

      if (signInData?.user) {
        const { data: userRole } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', signInData.user.id)
          .maybeSingle();

        if (userRole?.role !== selectedRole) {
          await supabase.auth.signOut();
          toast.error(`You are not registered as ${selectedRole === 'advocate' ? 'an Advocate' : 'a Clerk'}`);
          return;
        }

        toast.success('Login successful!');
        if (selectedRole === 'advocate') {
          navigate('/advocate', { replace: true });
        } else {
          navigate('/clerk', { replace: true });
        }
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Login failed';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setStep('role');
    setSelectedRole(null);
    setPhone('');
    setPassword('');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 page-transition">
      <Card className="w-full max-w-md shadow-lg animate-scale-in border-0">
        <CardHeader className="text-center pb-4">
          <div 
            className="mx-auto mb-4 cursor-pointer select-none"
            onClick={handleLogoTap}
          >
            <div className="w-20 h-20 bg-primary rounded-2xl flex items-center justify-center shadow-md">
              <span className="text-primary-foreground text-2xl font-bold">AS</span>
            </div>
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">Adv Sewa</CardTitle>
          <CardDescription className="text-sm">
            {step === 'role' && 'Select your role to continue'}
            {step === 'credentials' && `Login as ${selectedRole === 'advocate' ? 'Advocate' : 'Clerk'}`}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {step === 'role' && (
            <div className="space-y-3">
              <button
                onClick={() => handleRoleSelect('advocate')}
                className="w-full p-5 border rounded-2xl hover:border-primary hover:bg-accent/50 transition-all flex items-center gap-4 text-left shadow-sm active:scale-[0.98]"
              >
                <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                  <User className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-base">Advocate Login</h3>
                  <p className="text-xs text-muted-foreground">
                    Create court work requests and manage tasks
                  </p>
                </div>
              </button>

              <button
                onClick={() => handleRoleSelect('clerk')}
                className="w-full p-5 border rounded-2xl hover:border-primary hover:bg-accent/50 transition-all flex items-center gap-4 text-left shadow-sm active:scale-[0.98]"
              >
                <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                  <Briefcase className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-base">Clerk Login</h3>
                  <p className="text-xs text-muted-foreground">
                    Complete assigned tasks and upload proofs
                  </p>
                </div>
              </button>

              <div className="pt-2 text-center">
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
                <Label htmlFor="phone">Mobile Number</Label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-muted/30 rounded-xl border">
                    <span className="text-sm text-muted-foreground">+91</span>
                  </div>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="Enter 10-digit number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    maxLength={10}
                    className="flex-1 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  className="rounded-xl"
                />
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={goBack} className="flex-1 rounded-full h-12 active:scale-[0.97] transition-transform">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button 
                  onClick={handleLogin} 
                  disabled={loading || phone.length !== 10 || password.length < 6}
                  className="flex-1 rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
                >
                  {loading ? 'Logging in...' : 'Login'}
                </Button>
              </div>

              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => setShowForgotPassword(true)}
                  className="text-primary hover:underline"
                >
                  Forgot Password?
                </button>
                <button
                  onClick={() => setShowSignup(true)}
                  className="text-primary hover:underline font-medium"
                >
                  Sign Up
                </button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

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
    </div>
  );
}
