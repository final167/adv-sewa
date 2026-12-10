import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// Password recovery links are no longer used. Advocate/Clerk can change their
// password from their profile; the admin password is managed in Firebase.
export default function ResetPassword() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <KeyRound className="w-6 h-6 text-primary" />
          </div>
          <CardTitle>Password reset</CardTitle>
          <CardDescription>
            This reset link is no longer supported. Please log in, or contact support if you need help with your password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" onClick={() => navigate('/firebase-login', { replace: true })}>
            Go to login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
