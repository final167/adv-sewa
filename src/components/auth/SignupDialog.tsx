import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, CheckCircle2, User, Briefcase, ExternalLink } from 'lucide-react';

// Configuration flag - set to true to enable real OTP verification
const OTP_VERIFICATION_ENABLED = false;

type SignupStep = 'details' | 'otp' | 'success';
type UserRole = 'advocate' | 'clerk';

interface SignupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
}

const PRIVACY_POLICY_URL = 'https://sites.google.com/view/advsewaprivacypolicy/home';

export default function SignupDialog({ open, onOpenChange, role }: SignupDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<SignupStep>('details');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);

  const roleLabel = role === 'advocate' ? 'Advocate' : 'Clerk';
  const RoleIcon = role === 'advocate' ? User : Briefcase;

  const validateDetails = () => {
    if (!fullName.trim()) {
      toast.error('Please enter your full name');
      return false;
    }
    if (fullName.trim().length < 3) {
      toast.error('Name must be at least 3 characters');
      return false;
    }
    if (!phone || phone.length !== 10) {
      toast.error('Please enter a valid 10-digit phone number');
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

  const handleSendOtp = async () => {
    if (!validateDetails()) return;

    setLoading(true);
    try {
      // Check if phone already exists
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('phone_number', phone)
        .maybeSingle();

      if (existingProfile) {
        toast.error('This phone number is already registered. Please login instead.');
        setLoading(false);
        return;
      }

      // Send OTP (architecture ready for future enablement)
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone, action: 'send', role }
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      // Store demo OTP for display
      if (response.data?.demo_otp) {
        setDemoOtp(response.data.demo_otp);
      }

      toast.success('OTP sent to your mobile number');
      setStep('otp');

      // If OTP verification is disabled, auto-fill OTP after a short delay
      if (!OTP_VERIFICATION_ENABLED && response.data?.demo_otp) {
        setTimeout(() => {
          setOtp(response.data.demo_otp);
        }, 500);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send OTP';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndCreate = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    // OTP verification logic (skipped when disabled)
    if (OTP_VERIFICATION_ENABLED) {
      if (otp !== demoOtp) {
        toast.error('Invalid OTP');
        return;
      }
    }
    // When disabled, any 6-digit OTP is accepted (auto-verified)

    setLoading(true);
    try {
      // Create user with phone-based email
      const email = `${phone}@advsewa.app`;

      // Sign up the user
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { phone_number: phone, role, full_name: fullName }
        }
      });

      if (signUpError) {
        if (signUpError.message?.includes('already registered')) {
          toast.error('This phone number is already registered. Please login instead.');
          return;
        }
        throw signUpError;
      }

      if (signUpData?.user) {
        // Create profile
        const { error: profileError } = await supabase.from('profiles').insert([{
          user_id: signUpData.user.id,
          phone_number: phone,
          full_name: fullName.trim()
        }]);

        if (profileError && !profileError.message?.includes('duplicate')) {
          console.error('Profile creation error:', profileError);
        }

        // Assign role using security definer function
        await supabase.rpc('assign_initial_role' as never, {
          p_user_id: signUpData.user.id,
          p_role: role
        } as never);

        // Show success briefly
        setStep('success');
        toast.success('Account created successfully!');

        // Auto-login is already done via signUp, redirect after brief delay
        setTimeout(() => {
          onOpenChange(false);
          if (role === 'advocate') {
            navigate('/advocate', { replace: true });
          } else {
            navigate('/clerk', { replace: true });
          }
        }, 1500);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Signup failed';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('details');
    setFullName('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setOtp('');
    setDemoOtp('');
    setAgreedToPolicy(false);
    onOpenChange(false);
  };

  const goBack = () => {
    if (step === 'otp') {
      setStep('details');
      setOtp('');
    }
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
            {step === 'otp' && `Verify OTP sent to +91 ${phone}`}
            {step === 'success' && 'Welcome to Adv Sewa!'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Step 1: Details */}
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
                <Label htmlFor="signupPhone">Mobile Number *</Label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-muted rounded-md border">
                    <span className="text-sm text-muted-foreground">+91</span>
                  </div>
                  <Input
                    id="signupPhone"
                    type="tel"
                    placeholder="Enter 10-digit number"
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
                />
              </div>

              {/* Privacy Policy Checkbox */}
              <div className="flex items-start space-x-2 py-2">
                <Checkbox
                  id="privacy-policy"
                  checked={agreedToPolicy}
                  onCheckedChange={(checked) => setAgreedToPolicy(checked === true)}
                />
                <div className="grid gap-1.5 leading-none">
                  <label
                    htmlFor="privacy-policy"
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                  >
                    I agree to the Privacy & Policy *
                  </label>
                  <a 
                    href={PRIVACY_POLICY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline flex items-center gap-1"
                  >
                    View Privacy & Policy
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <Button 
                onClick={handleSendOtp} 
                disabled={loading || !agreedToPolicy}
                className="w-full"
              >
                {loading ? 'Sending OTP...' : 'Send OTP'}
              </Button>
            </>
          )}

          {/* Step 2: OTP Verification */}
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
                {!OTP_VERIFICATION_ENABLED && (
                  <p className="text-center text-xs text-green-600">
                    ✓ OTP auto-verified (demo mode)
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={goBack} className="flex-1">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button 
                  onClick={handleVerifyAndCreate} 
                  disabled={loading || otp.length !== 6}
                  className="flex-1"
                >
                  {loading ? 'Creating...' : 'Verify & Create'}
                </Button>
              </div>
            </>
          )}

          {/* Step 3: Success */}
          {step === 'success' && (
            <div className="text-center space-y-4 py-6">
              <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <div>
                <h3 className="font-semibold text-lg">Account Created!</h3>
                <p className="text-sm text-muted-foreground">
                  Redirecting to your dashboard...
                </p>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
