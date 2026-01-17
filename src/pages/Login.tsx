import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import AdminLoginDialog from '@/components/auth/AdminLoginDialog';
import ForgotPasswordDialog from '@/components/auth/ForgotPasswordDialog';
import { User, Briefcase, ArrowLeft } from 'lucide-react';

type UserRole = 'advocate' | 'clerk';
type LoginStep = 'role' | 'phone' | 'otp';

export default function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<LoginStep>('role');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [logoTapCount, setLogoTapCount] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const handleLogoTap = () => {
    const newCount = logoTapCount + 1;
    setLogoTapCount(newCount);
    
    if (newCount >= 3) {
      setShowAdminLogin(true);
      setLogoTapCount(0);
    }
    
    // Reset tap count after 2 seconds of no taps
    setTimeout(() => setLogoTapCount(0), 2000);
  };

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    setStep('phone');
  };

  const sendOTP = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Please enter a valid 10-digit phone number');
      return;
    }

    setLoading(true);
    try {
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone, action: 'send', role: selectedRole }
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      // For demo, store the OTP
      if (response.data?.demo_otp) {
        setDemoOtp(response.data.demo_otp);
      }

      toast.success('OTP sent successfully!');
      setStep('otp');
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send OTP';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const verifyAndLogin = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    // For demo, check against stored OTP
    if (otp !== demoOtp) {
      toast.error('Invalid OTP');
      return;
    }

    if (!selectedRole) {
      toast.error('Please select a role');
      return;
    }

    setLoading(true);
    try {
      // Create user with phone-based email (workaround for Supabase auth)
      const email = `${phone}@advsewa.app`;
      const password = `${phone}_secure_pwd_2024`;

      // Try to sign up first
      let { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { phone_number: phone, role: selectedRole }
        }
      });

      // If user exists, sign in instead
      if (signUpError?.message?.includes('already registered')) {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password
        });

        if (signInError) throw signInError;
        signUpData = signInData;
      } else if (signUpError) {
        throw signUpError;
      }

      if (signUpData?.user) {
        // Check if profile exists
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', signUpData.user.id)
          .maybeSingle();

        if (!existingProfile) {
          // Create profile
          await supabase.from('profiles').insert([{
            user_id: signUpData.user.id,
            phone_number: phone
          }]);
        }

        // Check if role exists
        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id, role')
          .eq('user_id', signUpData.user.id)
          .maybeSingle();

        if (!existingRole) {
          // Assign the selected role
          await supabase.rpc('assign_initial_role' as never, {
            p_user_id: signUpData.user.id,
            p_role: selectedRole
          } as never);
        }

        toast.success('Login successful!');
        
        // Redirect based on role
        if (selectedRole === 'advocate') {
          navigate('/advocate');
        } else {
          navigate('/clerk');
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
    if (step === 'otp') {
      setStep('phone');
      setOtp('');
    } else if (step === 'phone') {
      setStep('role');
      setSelectedRole(null);
      setPhone('');
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div 
            className="mx-auto mb-4 cursor-pointer select-none"
            onClick={handleLogoTap}
          >
            <div className="w-20 h-20 bg-primary rounded-2xl flex items-center justify-center">
              <span className="text-primary-foreground text-2xl font-bold">AS</span>
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Adv Sewa</CardTitle>
          <CardDescription>
            {step === 'role' && 'Select your role to continue'}
            {step === 'phone' && `Login as ${selectedRole === 'advocate' ? 'Advocate' : 'Clerk'}`}
            {step === 'otp' && 'Enter the OTP sent to your phone'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Step 1: Role Selection */}
          {step === 'role' && (
            <div className="space-y-4">
              <button
                onClick={() => handleRoleSelect('advocate')}
                className="w-full p-6 border-2 rounded-xl hover:border-primary hover:bg-accent transition-all flex items-center gap-4 text-left"
              >
                <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                  <User className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Advocate Login</h3>
                  <p className="text-sm text-muted-foreground">
                    Create court work requests and manage tasks
                  </p>
                </div>
              </button>

              <button
                onClick={() => handleRoleSelect('clerk')}
                className="w-full p-6 border-2 rounded-xl hover:border-primary hover:bg-accent transition-all flex items-center gap-4 text-left"
              >
                <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                  <Briefcase className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Clerk Login</h3>
                  <p className="text-sm text-muted-foreground">
                    Complete assigned tasks and upload proofs
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Step 2: Phone Number */}
          {step === 'phone' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="phone">Mobile Number</Label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-muted rounded-md border">
                    <span className="text-sm text-muted-foreground">+91</span>
                  </div>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="Enter 10-digit number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    maxLength={10}
                    className="flex-1"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={goBack} className="flex-1">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button 
                  onClick={sendOTP} 
                  disabled={loading || phone.length !== 10}
                  className="flex-1"
                >
                  {loading ? 'Sending...' : 'Send OTP'}
                </Button>
              </div>
              <div className="text-center">
                <button
                  onClick={() => setShowForgotPassword(true)}
                  className="text-sm text-primary hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
            </>
          )}

          {/* Step 3: OTP Verification */}
          {step === 'otp' && (
            <>
              <div className="space-y-4">
                <Label>Enter OTP</Label>
                <div className="flex justify-center">
                  <InputOTP value={otp} onChange={setOtp} maxLength={6}>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                {demoOtp && (
                  <p className="text-center text-sm text-muted-foreground">
                    Demo OTP: <span className="font-mono font-bold">{demoOtp}</span>
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={goBack} className="flex-1">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button 
                  onClick={verifyAndLogin} 
                  disabled={loading || otp.length !== 6}
                  className="flex-1"
                >
                  {loading ? 'Verifying...' : 'Verify & Login'}
                </Button>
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
    </div>
  );
}
