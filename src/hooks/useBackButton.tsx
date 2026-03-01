import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const HOME_ROUTES = ['/advocate', '/clerk', '/admin', '/login'];

export function useBackButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showExitDialog, setShowExitDialog] = useState(false);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const isHome = HOME_ROUTES.includes(location.pathname);

      if (isHome) {
        // Prevent back navigation, show exit dialog
        e.preventDefault();
        window.history.pushState(null, '', location.pathname);
        setShowExitDialog(true);
      }
      // Otherwise, default browser back behavior applies
    };

    // Push an extra history entry so we can intercept the back button
    window.history.pushState(null, '', location.pathname);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [location.pathname]);

  const ExitDialog = () => (
    <AlertDialog open={showExitDialog} onOpenChange={setShowExitDialog}>
      <AlertDialogContent className="max-w-xs">
        <AlertDialogHeader>
          <AlertDialogTitle>Exit App?</AlertDialogTitle>
          <AlertDialogDescription>
            Do you want to exit the app?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="rounded-full"
            onClick={() => {
              // Go back twice to actually exit (one for our pushState, one for real)
              window.history.go(-2);
            }}
          >
            Exit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ExitDialog };
}
