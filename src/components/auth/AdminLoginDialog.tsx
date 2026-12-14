import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/integrations/firebase/config';
import { signInWithEmail, signOutFirebase } from '@/integrations/firebase/auth';
import { registerAdminDirectory } from '@/integrations/firebase/backend';
import { waitForIdentity } from '@/hooks/useAuth';
import { Eye, EyeOff, Shield, Loader2 } from 'lucide-react';

// Internal Firebase account used for the password-only admin screen.
// The admin never types this; only the password is entered in the dialog.
// The new address is tried first; the old one stays as a fallback so the admin can never be locked out
// while the new account is being created. Remove the old one once the new account works.
const ADMIN_LOGIN_EMAILS = ['advsewa@gmail.com', 'admin@advsewa.app'];

interface AdminLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminLoginDialog({ open, onOpenChange }: AdminLoginDialogProps) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleAdminLogin = async () => {
    if (!password || loading) return;
    setLoading(true);
    try {
      // Admin access is granted only if an `admins/{uid}` document exists
      // (created manually in the Firebase console, never from the app).
      let fbUser: Awaited<ReturnType<typeof signInWithEmail>> | null = null;
      let lastError: unknown = null;
      for (const email of ADMIN_LOGIN_EMAILS) {
        try {
          const u = await signInWithEmail(email, password);
          let isAdmin = false;
          if (db) {
            const adminSnap = await getDoc(doc(db, 'admins', u.uid));
            isAdmin = adminSnap.exists();
          }
          if (isAdmin) { fbUser = u; break; }
          await signOutFirebase();
          lastError = new Error('This account is not authorized for admin access');
        } catch (e) {
          lastError = e;
          const c = (e as { code?: string } | null)?.code ?? '';
          // Only move on to the next address when this one simply did not accept the login
          if (!/invalid-credential|wrong-password|user-not-found|invalid-email/i.test(c)) throw e;
        }
      }
      if (!fbUser) throw lastError ?? new Error('Admin login failed');

      await registerAdminDirectory(fbUser.uid);
      await waitForIdentity(fbUser.uid);

      toast.success('Admin login successful!');
      setPassword('');
      onOpenChange(false);
      navigate('/admin', { replace: true });
    } catch (error: unknown) {
      const code = (error as { code?: string } | null)?.code ?? '';
      const message = error instanceof Error ? error.message : 'Admin login failed';
      if (/invalid-credential|wrong-password|user-not-found|invalid-email/i.test(code + ' ' + message)) {
        toast.error('Invalid admin password.');
      } else if (/too-many-requests/i.test(code + ' ' + message)) {
        toast.error('Too many attempts. Please try again later.');
      } else {
        try { await signOutFirebase(); } catch { /* ignore cleanup errors */ }
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPassword('');
    setShowPassword(false);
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
            Enter the admin password to continue.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  className="pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2 rounded-lg"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </div>
            <Button
              onClick={handleAdminLogin}
              disabled={loading || !password}
              className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
            >
              {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying...</> : 'Continue'}
            </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
