import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Loader2, ListTodo, Clock, AlertCircle, User as UserIcon, Phone } from 'lucide-react';
import { toast } from 'sonner';

export default function ClerkHome() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user?.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const contactNumberFromProfile = (profile as Record<string, unknown> | null | undefined)?.contact_number as string | undefined;
  const needsContact = !profileLoading && !!profile && !contactNumberFromProfile;

  const [contact, setContact] = useState('');
  const [saving, setSaving] = useState(false);

  // Prefill name if missing too
  const [fullName, setFullName] = useState('');
  useEffect(() => {
    if (profile?.full_name) setFullName(profile.full_name);
  }, [profile?.full_name]);

  const saveContact = async () => {
    if (!/^\d{10}$/.test(contact)) {
      toast.error('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      const updates: Record<string, unknown> = { contact_number: contact };
      if (fullName.trim() && fullName.trim() !== profile?.full_name) updates.full_name = fullName.trim();
      const { error } = await supabase.from('profiles').update(updates as never).eq('user_id', user.id);
      if (error) throw error;
      toast.success('Profile updated successfully');
      queryClient.invalidateQueries({ queryKey: ['profile', user.id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save profile. Please check your internet connection and try again.');
    } finally {
      setSaving(false);
    }
  };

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
    enabled: !!user?.id && !needsContact,
  });

  const isVerified = profile?.verification_status === 'verified';
  const isPending = profile?.verification_status === 'pending';

  // First-login gate: contact number required before dashboard
  if (needsContact) {
    return (
      <BottomNav>
        <NativeHeader title="Complete Your Profile" />
        <div className="px-4 py-6 max-w-[420px] mx-auto">
          <Card className="shadow-lg animate-scale-in">
            <CardHeader className="text-center pb-3">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-2">
                <UserIcon className="w-7 h-7 text-primary" />
              </div>
              <CardTitle className="text-xl">Complete Your Profile</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Please add your contact number so Admin can reach you about assignments.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[13px]">Full Name</Label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[13px] flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> Contact Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={contact}
                  onChange={(e) => setContact(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground">
                  Required field. Numbers only. Exactly 10 digits.
                </p>
              </div>
              <Button onClick={saveContact} disabled={saving} className="w-full h-11 rounded-full">
                {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : 'Save & Continue'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </BottomNav>
    );
  }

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
                <span className="text-sm text-muted-foreground">Contact</span>
                <span className="text-sm font-medium">{contactNumberFromProfile || profile?.phone_number}</span>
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
