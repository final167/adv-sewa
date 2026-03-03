import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Loader2, ListTodo, Clock, AlertCircle } from 'lucide-react';

export default function ClerkHome() {
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user?.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: stats, isLoading } = useQuery({
    queryKey: ['clerk-stats', user?.id],
    queryFn: async () => {
      const { data: assigned } = await supabase
        .from('orders')
        .select('id', { count: 'exact' })
        .eq('clerk_id', user?.id)
        .in('status', ['assigned', 'in_process']);
      
      const { data: completed } = await supabase
        .from('orders')
        .select('id', { count: 'exact' })
        .eq('clerk_id', user?.id)
        .in('status', ['completed', 'proof_uploaded', 'payment_initiated', 'payment_received']);

      return {
        pending: assigned?.length || 0,
        completed: completed?.length || 0,
      };
    },
    enabled: !!user?.id,
  });

  const isVerified = profile?.verification_status === 'verified';
  const isPending = profile?.verification_status === 'pending';

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {profile?.full_name || 'Clerk'}</h1>
          <p className="text-muted-foreground text-sm">
            {isVerified ? 'Verified Clerk' : 'Verification Pending'}
          </p>
        </div>

        {/* Verification Alert */}
        {isPending && (
          <AnimatedCard index={0}>
            <Card className="border-yellow-500/50 bg-yellow-50 dark:bg-yellow-900/20">
              <CardContent className="pt-6">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-6 h-6 text-yellow-600" />
                  <div>
                    <h3 className="font-semibold text-yellow-800 dark:text-yellow-200">
                      Verification Pending
                    </h3>
                    <p className="text-sm text-yellow-700 dark:text-yellow-300">
                      Please upload your Clerk ID/Court Pass in Profile to get verified and receive tasks.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </AnimatedCard>
        )}

        {/* Stats */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <AnimatedCard index={1}>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-primary mb-2">
                    <Clock className="w-4 h-4" />
                    <span className="text-sm">Pending</span>
                  </div>
                  <p className="text-3xl font-bold">{stats?.pending || 0}</p>
                  <p className="text-xs text-muted-foreground">Active tasks</p>
                </CardContent>
              </Card>
            </AnimatedCard>
            <AnimatedCard index={2}>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-green-600 mb-2">
                    <ListTodo className="w-4 h-4" />
                    <span className="text-sm">Completed</span>
                  </div>
                  <p className="text-3xl font-bold">{stats?.completed || 0}</p>
                  <p className="text-xs text-muted-foreground">Total done</p>
                </CardContent>
              </Card>
            </AnimatedCard>
          </div>
        )}

        {/* Quick Actions */}
        <AnimatedCard index={3}>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quick Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge variant={isVerified ? "default" : "secondary"}>
                  {isVerified ? 'Verified' : 'Pending'}
                </Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Phone</span>
                <span className="text-sm font-medium">{profile?.phone_number}</span>
              </div>
              {isVerified && (
                <p className="text-xs text-muted-foreground pt-2 border-t">
                  Tasks are assigned by admin. Check Tasks tab for new assignments.
                </p>
              )}
            </CardContent>
          </Card>
        </AnimatedCard>
      </div>
    </BottomNav>
  );
}
