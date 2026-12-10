import { useCallback, useRef, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from '@/integrations/firebase/config';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Lock } from 'lucide-react';

// After one correct password, edits stay unlocked for this long (per browser tab).
const UNLOCK_MS = 5 * 60 * 1000;
let unlockedUntil = 0;

/** Force the password to be asked again on the next edit (used on sign-out). */
export const lockAdminEdits = () => { unlockedUntil = 0; };

/**
 * Password check before any admin edit.
 *
 *   const { confirmAdmin, gateDialog } = useAdminGate();
 *   const save = async () => {
 *     if (!(await confirmAdmin())) return;
 *     ...write to the database...
 *   };
 *   return (<>{gateDialog} ...</>);
 *
 * The password is never stored in the app. Firebase re-checks it against the
 * signed-in admin account (reauthenticateWithCredential).
 */
export function useAdminGate() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const finish = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(false);
    setPassword('');
    setError(null);
    setChecking(false);
  }, []);

  const confirmAdmin = useCallback((): Promise<boolean> => {
    if (Date.now() < unlockedUntil) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setOpen(true);
    });
  }, []);

  const verify = async () => {
    const user = auth?.currentUser;
    if (!user?.email) {
      setError('Admin session not found. Please log in again.');
      return;
    }
    if (!password) {
      setError('Enter the admin password.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      unlockedUntil = Date.now() + UNLOCK_MS;
      finish(true);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      setError(code === 'auth/too-many-requests'
        ? 'Too many wrong attempts. Please wait a few minutes.'
        : 'Wrong admin password.');
      setChecking(false);
    }
  };

  const gateDialog = (
    <Dialog open={open} onOpenChange={(o) => { if (!o) finish(false); }}>
      <DialogContent className="max-w-sm">
        <form onSubmit={(e) => { e.preventDefault(); void verify(); }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-4 h-4" /> Admin password
            </DialogTitle>
            <DialogDescription>
              Enter the admin password to save this change. You won't be asked again for 5 minutes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="admin-gate-password">Password</Label>
            <Input
              id="admin-gate-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => finish(false)} disabled={checking}>
              Cancel
            </Button>
            <Button type="submit" disabled={checking}>
              {checking && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  return { confirmAdmin, gateDialog };
}
