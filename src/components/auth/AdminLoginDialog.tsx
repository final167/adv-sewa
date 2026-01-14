import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Shield } from 'lucide-react';

const ADMIN_PASSWORD = 'merapassword';
const ADMIN_PHONE = '8745016857';

type AdminStep = 'password' | 'otp';

interface AdminLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminLoginDialog({ open, onOpenChange }: AdminLoginDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<AdminStep>('password');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');

  const handlePasswordSubmit = async () => {
    if (password !== ADMIN_PASSWORD) {
      toast.error('Invalid password');
      return;
    }

    setLoading(true);
    try {
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone: ADMIN_PHONE, action: 'send' }
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (response.data?.demo_otp) {
        setDemoOtp(response.data.demo_otp);
      }

      toast.success(`OTP sent to ${ADMIN_PHONE}`);
      setStep('otp');
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send OTP';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleOTPVerify = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    if (otp !== demoOtp) {
      toast.error('Invalid OTP');
      return;
    }

    setLoading(true);
    try {
      // Admin login with fixed credentials
      const email = `admin@advsewa.app`;
      const adminPassword = `admin_secure_pwd_2024`;

      // Try to sign in first
      let { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: adminPassword
      });

      // If admin doesn't exist, create admin account
      if (signInError?.message?.includes('Invalid login credentials')) {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password: adminPassword,
          options: {
            data: { phone_number: ADMIN_PHONE, role: 'admin' }
          }
        });

        if (signUpError) throw signUpError;
        signInData = signUpData;
      } else if (signInError) {
        throw signInError;
      }

      if (signInData?.user) {
        // Check if profile exists
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', signInData.user.id)
          .maybeSingle();

        if (!existingProfile) {
          await supabase.from('profiles').insert({
            user_id: signInData.user.id,
            phone_number: ADMIN_PHONE,
            full_name: 'Admin'
          });
        }

        // Check if admin role exists
        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id')
          .eq('user_id', signInData.user.id)
          .maybeSingle();

        if (!existingRole) {
          // Assign admin role using the security definer function
          await supabase.rpc('assign_initial_role' as never, {
            p_user_id: signInData.user.id,
            p_role: 'admin'
          } as never);
        }

        toast.success('Admin login successful!');
        onOpenChange(false);
        navigate('/');
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Admin login failed';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('password');
    setPassword('');
    setOtp('');
    setDemoOtp('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2">
            <div className="w-12 h-12 bg-destructive/10 rounded-full flex items-center justify-center">
              <Shield className="w-6 h-6 text-destructive" />
            </div>
          </div>
          <DialogTitle className="text-center">Admin Access</DialogTitle>
          <DialogDescription className="text-center">
            {step === 'password' && 'Enter admin password to continue'}
            {step === 'otp' && `OTP sent to ${ADMIN_PHONE}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {step === 'password' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="admin-password">Password</Label>
                <Input
                  id="admin-password"
                  type="password"
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button 
                onClick={handlePasswordSubmit} 
                disabled={loading || !password}
                className="w-full"
              >
                {loading ? 'Verifying...' : 'Continue'}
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
                <Button variant="outline" onClick={() => setStep('password')} className="flex-1">
                  Back
                </Button>
                <Button 
                  onClick={handleOTPVerify} 
                  disabled={loading || otp.length !== 6}
                  className="flex-1"
                >
                  {loading ? 'Verifying...' : 'Login'}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
