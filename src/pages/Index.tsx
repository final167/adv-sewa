import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Loader2 } from 'lucide-react';

export default function Index() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        // First-time user → Sign Up. Returning visitor → Login.
        const visited = localStorage.getItem('adv_sewa_visited');
        if (visited) {
          navigate('/firebase-login', { replace: true });
        } else {
          localStorage.setItem('adv_sewa_visited', '1');
          navigate('/firebase-signup', { replace: true });
        }
      } else if (role === 'admin') {
        navigate('/admin');
      } else if (role === 'clerk') {
        navigate('/clerk');
      } else if (role === 'advocate') {
        navigate('/advocate');
      }
      // If no role yet, stay on this page
    }
  }, [user, role, loading, navigate]);


  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Show pending role message
  if (user && !role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center space-y-4 max-w-md">
          <div className="w-20 h-20 bg-primary rounded-2xl flex items-center justify-center mx-auto">
            <span className="text-primary-foreground text-2xl font-bold">AS</span>
          </div>
          <h1 className="text-2xl font-bold">Adv Sewa</h1>
          <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <p className="text-yellow-800 dark:text-yellow-200">
              Your role is pending assignment. Please wait for admin approval.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
