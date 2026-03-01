import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Shield, Loader2, ShieldCheck } from 'lucide-react';

const ADMIN_PASSWORD = 'merapassword';
const ADMIN_PHONE = '8745016857';

type AdminStep = 'password' | 'otp';

interface AdminLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export default function AdminLoginDialog({ open, onOpenChange }: AdminLoginDialogProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<AdminStep>('password');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleAdminLogin = useCallback(async () => {
    setVerifying(true);
    setLoading(true);
    try {
      const email = `admin@advsewa.app`;
      const adminPassword = `admin_secure_pwd_2024`;

      let { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: adminPassword
      });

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

        const { data: existingRole } = await supabase
          .from('user_roles')
          .select('id')
          .eq('user_id', signInData.user.id)
          .maybeSingle();

        if (!existingRole) {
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
      setVerifying(false);
    }
  }, [navigate, onOpenChange]);

  // Auto-verify after OTP fills
  useEffect(() => {
    if (step === 'otp' && otp.length === 6 && otp === generatedOtp && !verifying) {
      handleAdminLogin();
    }
  }, [otp, step, generatedOtp, verifying, handleAdminLogin]);

  const handlePasswordSubmit = async () => {
    if (password !== ADMIN_PASSWORD) {
      toast.error('Invalid password');
      return;
    }

    setLoading(true);
    try {
      const newOtp = generateOTP();
      setGeneratedOtp(newOtp);
      
      toast.success('Verifying admin access...');
      setStep('otp');

      setTimeout(() => {
        setOtp(newOtp);
      }, 600);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('password');
    setPassword('');
    setOtp('');
    setGeneratedOtp('');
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
            {step === 'otp' && 'Verifying admin identity'}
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
                  onKeyDown={(e) => e.key === 'Enter' && handlePasswordSubmit()}
                />
              </div>
              <Button 
                onClick={handlePasswordSubmit} 
                disabled={loading || !password}
                className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
              >
                {loading ? 'Verifying...' : 'Continue'}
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
                  <p className="text-sm text-muted-foreground">Verifying admin access</p>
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
