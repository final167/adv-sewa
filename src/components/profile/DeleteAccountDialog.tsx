import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteUser } from 'firebase/auth';
import { doc, deleteDoc } from 'firebase/firestore';
import { auth, db } from '@/integrations/firebase/config';
import { useAuth } from '@/hooks/useAuth';
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Loader2, Trash2 } from 'lucide-react';

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteAccountDialog({ open, onOpenChange }: DeleteAccountDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const current = auth?.currentUser;
      if (!current || !db) throw new Error('Please log in again to delete your account.');
      try {
        // Remove the profile first, then the login itself.
        await deleteDoc(doc(db, 'users', current.uid));
        await deleteUser(current);
      } catch (err: unknown) {
        const code = (err as { code?: string } | null)?.code ?? '';
        if (code === 'auth/requires-recent-login') {
          throw new Error('For security, please log out and log in again, then delete your account.');
        }
        throw err;
      }
      await signOut();
      toast.success('Your account has been deleted successfully.');
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete account');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={deleting ? undefined : onOpenChange}>
      <AlertDialogContent className="max-w-[90vw] sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-destructive" />
            Delete Account
          </AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to permanently delete your account? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={deleting} className="flex-1">
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting} className="flex-1">
            {deleting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Deleting...</> : 'Delete Permanently'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
