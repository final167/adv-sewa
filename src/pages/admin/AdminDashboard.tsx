import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Shield, LogOut } from 'lucide-react';

export default function AdminDashboard() {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Admin Panel</h1>
            <p className="text-muted-foreground text-sm">Adv Sewa Administration</p>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut}>
            <LogOut className="w-5 h-5" />
          </Button>
        </div>

        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Shield className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold">Phase 2 Complete</h3>
                <p className="text-sm text-muted-foreground">
                  Core flows for Advocate & Clerk are ready. Admin dashboard with full controls will be built in Phase 3.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 space-y-3">
            <h3 className="font-medium">Admin Capabilities (Phase 3)</h3>
            <ul className="text-sm text-muted-foreground space-y-2">
              <li>✓ Verify advocates & clerks</li>
              <li>✓ Manage work types & pricing</li>
              <li>✓ Assign tasks to clerks</li>
              <li>✓ Manage payments</li>
              <li>✓ View all orders</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
