import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Loader2, ListTodo, Clock, AlertCircle } from 'lucide-react';

export default function ClerkHome() {
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user?.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: stats, isLoading } = useQuery({
    queryKey: ['clerk-stats', user?.id],
    queryFn: async () => {
      const { data: assigned } = await supabase
        .from('orders').select('id', { count: 'exact' })
        .eq('clerk_id', user?.id).in('status', ['assigned', 'in_process']);
      const { data: completed } = await supabase
        .from('orders').select('id', { count: 'exact' })
        .eq('clerk_id', user?.id).in('status', ['completed', 'proof_uploaded', 'payment_initiated', 'payment_received']);
      return { pending: assigned?.length || 0, completed: completed?.length || 0 };
    },
    enabled: !!user?.id,
  });

  const isVerified = profile?.verification_status === 'verified';
  const isPending = profile?.verification_status === 'pending';

  return (
    <BottomNav>
      <NativeHeader 
        title={`Welcome, ${profile?.full_name || 'Clerk'}`}
        subtitle={isVerified ? 'Verified Clerk' : 'Verification Pending'}
      />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">
        {isPending && (
          <AnimatedCard index={0}>
            <Card className="bg-warning/5">
              <CardContent className="py-4 px-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-warning/10 flex items-center justify-center flex-shrink-0">
                    <AlertCircle className="w-5 h-5 text-warning" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[15px]">Verification Pending</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      Upload your Clerk ID/Court Pass in Profile to get verified.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </AnimatedCard>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <AnimatedCard index={1}>
              <Card className="bg-primary/5">
                <CardContent className="p-4">
                  <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
                    <Clock className="w-5 h-5 text-primary" />
                  </div>
                  <p className="text-xs text-muted-foreground font-medium">Pending</p>
                  <p className="text-3xl font-bold mt-0.5">{stats?.pending || 0}</p>
                  <p className="text-xs text-muted-foreground">Active tasks</p>
                </CardContent>
              </Card>
            </AnimatedCard>
            <AnimatedCard index={2}>
              <Card className="bg-success/5">
                <CardContent className="p-4">
                  <div className="w-10 h-10 rounded-2xl bg-success/10 flex items-center justify-center mb-3">
                    <ListTodo className="w-5 h-5 text-success" />
                  </div>
                  <p className="text-xs text-muted-foreground font-medium">Completed</p>
                  <p className="text-3xl font-bold mt-0.5">{stats?.completed || 0}</p>
                  <p className="text-xs text-muted-foreground">Total done</p>
                </CardContent>
              </Card>
            </AnimatedCard>
          </div>
        )}

        <AnimatedCard index={3}>
          <Card>
            <CardHeader>
              <CardTitle>Quick Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge className={isVerified ? "bg-success/10 text-success border-0" : "bg-muted text-muted-foreground border-0"}>
                  {isVerified ? 'Verified' : 'Pending'}
                </Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Phone</span>
                <span className="text-sm font-medium">{profile?.phone_number}</span>
              </div>
              {isVerified && (
                <p className="text-xs text-muted-foreground pt-3 border-t border-border">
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