import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, LogOut, User, Shield, Briefcase } from 'lucide-react';

export default function Index() {
  const { user, role, loading, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login');
    }
  }, [user, loading, navigate]);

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

  if (!user) {
    return null;
  }

  const getRoleIcon = () => {
    switch (role) {
      case 'admin':
        return <Shield className="w-8 h-8 text-destructive" />;
      case 'clerk':
        return <Briefcase className="w-8 h-8 text-primary" />;
      case 'advocate':
      default:
        return <User className="w-8 h-8 text-primary" />;
    }
  };

  const getRoleTitle = () => {
    switch (role) {
      case 'admin':
        return 'Admin Dashboard';
      case 'clerk':
        return 'Clerk Dashboard';
      case 'advocate':
        return 'Advocate Dashboard';
      default:
        return 'Dashboard';
    }
  };

  const getRoleDescription = () => {
    switch (role) {
      case 'admin':
        return 'Manage users, verify documents, assign tasks, and control pricing.';
      case 'clerk':
        return 'View and complete assigned tasks, upload proofs.';
      case 'advocate':
        return 'Create court work requests, track orders, and manage payments.';
      default:
        return 'Your role is pending assignment.';
    }
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Adv Sewa</h1>
            <p className="text-sm text-muted-foreground">Phase 1 Complete</p>
          </div>
          <Button variant="outline" size="icon" onClick={signOut}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>

        {/* User Card */}
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 w-16 h-16 bg-accent rounded-full flex items-center justify-center">
              {getRoleIcon()}
            </div>
            <CardTitle>{getRoleTitle()}</CardTitle>
            <CardDescription>{getRoleDescription()}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-muted rounded-lg p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Phone</span>
                <span className="font-medium">{user.user_metadata?.phone_number || 'N/A'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Role</span>
                <span className="font-medium capitalize">{role || 'Pending'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Status</span>
                <span className="font-medium text-green-600">Active</span>
              </div>
            </div>

            {!role && (
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <p className="text-sm text-yellow-800 dark:text-yellow-200">
                  Your role is pending assignment. Please wait for admin approval.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Phase 1 Completion Notice */}
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="pt-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                <span className="text-2xl">✓</span>
              </div>
              <h3 className="font-semibold">Phase 1 Complete</h3>
              <p className="text-sm text-muted-foreground">
                Authentication system with role-based access is ready. 
                Dashboards will be built in Phase 2.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
