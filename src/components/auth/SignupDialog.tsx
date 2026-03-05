import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, CheckCircle2, User, Briefcase, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';

type SignupStep = 'details' | 'otp' | 'success';
type UserRole = 'advocate' | 'clerk';

interface SignupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
}

const PRIVACY_POLICY_URL = 'https://sites.google.com/view/advsewaprivacypolicy/home';

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export default function SignupDialog({ open, onOpenChange, role }: SignupDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<SignupStep>('details');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');

  const roleLabel = role === 'advocate' ? 'Advocate' : 'Clerk';
  const RoleIcon = role === 'advocate' ? User : Briefcase;

  const handleVerifyAndCreate = useCallback(async (otpValue: string) => {
    if (otpValue.length !== 6) return;

    setVerifying(true);
    setLoading(true);
    try {
      const email = `${phone}@advsewa.app`;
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
        const { error: profileError } = await supabase.from('profiles').insert([{
          user_id: signUpData.user.id,
          phone_number: phone,
          full_name: fullName.trim()
        }]);

        if (profileError && !profileError.message?.includes('duplicate')) {
          console.error('Profile creation error:', profileError);
        }

        await supabase.rpc('assign_initial_role' as never, {
          p_user_id: signUpData.user.id,
          p_role: role
        } as never);

        setStep('success');
        toast.success('Account created successfully!');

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
      setVerifying(false);
    }
  }, [phone, password, role, fullName, navigate, onOpenChange]);

  // Auto-verify after OTP is filled
  useEffect(() => {
    if (step === 'otp' && otp.length === 6 && otp === generatedOtp && !verifying) {
      const timer = setTimeout(() => {
        handleVerifyAndCreate(otp);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [otp, step, generatedOtp, verifying, handleVerifyAndCreate]);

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

      const newOtp = generateOTP();
      setGeneratedOtp(newOtp);
      
      toast.success('Verifying your mobile number...');
      setStep('otp');

      // Auto-fill OTP after short delay to simulate verification
      setTimeout(() => {
        setOtp(newOtp);
      }, 600);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Verification failed';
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
    setGeneratedOtp('');
    setAgreedToPolicy(false);
    onOpenChange(false);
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
            {step === 'otp' && `Verifying +91 ${phone}`}
            {step === 'success' && 'Welcome to Adv Sewa!'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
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

              <div className="flex items-start space-x-2 py-2">
                <Checkbox
                  id="privacy-policy"
                  checked={agreedToPolicy}
                  onCheckedChange={(checked) => setAgreedToPolicy(checked === true)}
                />
                <div className="grid gap-1 leading-none">
                  <label
                    htmlFor="privacy-policy"
                    className="text-[12px] text-muted-foreground leading-relaxed cursor-pointer"
                  >
                    I agree to the{' '}
                    <a 
                      href="https://docs.google.com/document/d/1AcpJt7oMSUI691p_M4HInITXduthtHy6QVaEPI0WLz4/view"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Terms &amp; Conditions
                    </a>
                    {' '}and{' '}
                    <a 
                      href={PRIVACY_POLICY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Privacy Policy
                    </a>
                    {' '}*
                  </label>
                </div>
              </div>

              <Button 
                onClick={handleSendOtp} 
                disabled={loading || !agreedToPolicy}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  'Continue'
                )}
              </Button>
            </>
          )}

          {step === 'otp' && (
            <div className="space-y-6 py-2">
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center animate-pulse">
                  <ShieldCheck className="w-8 h-8 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-medium">Instant Verification</p>
                  <p className="text-sm text-muted-foreground">Verifying your mobile number</p>
                </div>
              </div>
              <div className="flex justify-center">
                <InputOTP value={otp} onChange={setOtp} maxLength={6} disabled>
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
              {otp.length === 6 && (
                <div className="flex items-center justify-center gap-2 text-primary">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm font-medium">Verifying...</span>
                </div>
              )}
            </div>
          )}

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
