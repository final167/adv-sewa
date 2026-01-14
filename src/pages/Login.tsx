import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import AdminLoginDialog from '@/components/auth/AdminLoginDialog';

type UserRole = 'advocate' | 'clerk';
type LoginStep = 'phone' | 'otp' | 'role';

export default function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<LoginStep>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('advocate');
  const [loading, setLoading] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [logoTapCount, setLogoTapCount] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);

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

  const sendOTP = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Please enter a valid 10-digit phone number');
      return;
    }

    setLoading(true);
    try {
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone, action: 'send' }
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

  const verifyOTP = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    setLoading(true);
    try {
      // For demo, check against stored OTP
      if (otp !== demoOtp) {
        throw new Error('Invalid OTP');
      }

      // OTP verified, move to role selection
      setStep('role');
      toast.success('OTP verified successfully!');
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'OTP verification failed';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const completeLogin = async () => {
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
          await supabase.from('profiles').insert({
            user_id: signUpData.user.id,
            phone_number: phone
          });
        }

        // Check if role exists
        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id')
          .eq('user_id', signUpData.user.id)
          .maybeSingle();

        if (!existingRole) {
          // Assign initial role using the security definer function
          await supabase.rpc('assign_initial_role' as never, {
            p_user_id: signUpData.user.id,
            p_role: selectedRole
          } as never);
        }

        toast.success('Login successful!');
        navigate('/');
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Login failed';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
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
            {step === 'phone' && 'Enter your mobile number to continue'}
            {step === 'otp' && 'Enter the OTP sent to your phone'}
            {step === 'role' && 'Select your role to continue'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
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
              <Button 
                onClick={sendOTP} 
                disabled={loading || phone.length !== 10}
                className="w-full"
              >
                {loading ? 'Sending OTP...' : 'Send OTP'}
              </Button>
            </>
          )}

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
                <Button variant="outline" onClick={() => setStep('phone')} className="flex-1">
                  Back
                </Button>
                <Button 
                  onClick={verifyOTP} 
                  disabled={loading || otp.length !== 6}
                  className="flex-1"
                >
                  {loading ? 'Verifying...' : 'Verify OTP'}
                </Button>
              </div>
            </>
          )}

          {step === 'role' && (
            <>
              <div className="space-y-4">
                <Label>Select Your Role</Label>
                <RadioGroup 
                  value={selectedRole} 
                  onValueChange={(v) => setSelectedRole(v as UserRole)}
                  className="space-y-3"
                >
                  <div className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-accent cursor-pointer">
                    <RadioGroupItem value="advocate" id="advocate" />
                    <Label htmlFor="advocate" className="flex-1 cursor-pointer">
                      <span className="font-medium">Advocate</span>
                      <p className="text-sm text-muted-foreground">
                        Create court work requests and manage tasks
                      </p>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-accent cursor-pointer">
                    <RadioGroupItem value="clerk" id="clerk" />
                    <Label htmlFor="clerk" className="flex-1 cursor-pointer">
                      <span className="font-medium">Clerk</span>
                      <p className="text-sm text-muted-foreground">
                        Complete assigned tasks and upload proofs
                      </p>
                    </Label>
                  </div>
                </RadioGroup>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('otp')} className="flex-1">
                  Back
                </Button>
                <Button 
                  onClick={completeLogin} 
                  disabled={loading}
                  className="flex-1"
                >
                  {loading ? 'Logging in...' : 'Continue'}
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
    </div>
  );
}
