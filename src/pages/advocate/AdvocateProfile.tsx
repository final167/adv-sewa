import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import ChangePasswordDialog from '@/components/auth/ChangePasswordDialog';
 import { SupportTickets } from '@/components/support/SupportTickets';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
 import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
 import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from 'sonner';
 import { User, Mail, Phone, FileText, Camera, LogOut, CheckCircle2, Loader2, KeyRound, MapPin, MessageSquare } from 'lucide-react';

export default function AdvocateProfile() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const { data: profile, isLoading } = useQuery({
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

  const updateProfile = useMutation({
    mutationFn: async (updates: Record<string, unknown>) => {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', user?.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', user?.id] });
      toast.success('Profile updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      await updateProfile.mutateAsync({ avatar_url: publicUrl });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Upload failed';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const profileCompletion = () => {
    let completed = 0;
    let total = 4;
    if (profile?.full_name) completed++;
    if (profile?.phone_number) completed++;
    if (profile?.email) completed++;
    if (profile?.enrollment_number) completed++;
    return Math.round((completed / total) * 100);
  };

  const isVerified = profile?.verification_status === 'verified';

  if (isLoading) {
    return (
      <BottomNav>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      </BottomNav>
    );
  }

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Profile</h1>
          <Button variant="ghost" size="icon" onClick={handleLogout}>
            <LogOut className="w-5 h-5" />
          </Button>
        </div>

         <Tabs defaultValue="profile" className="w-full">
           <TabsList className="grid w-full grid-cols-2">
             <TabsTrigger value="profile">
               <User className="w-4 h-4 mr-1" />
               Profile
             </TabsTrigger>
             <TabsTrigger value="support">
               <MessageSquare className="w-4 h-4 mr-1" />
               Support
             </TabsTrigger>
           </TabsList>

           <TabsContent value="profile" className="space-y-4 mt-4">
             {/* Avatar & Name */}
             <Card>
               <CardContent className="pt-6">
                 <div className="flex flex-col items-center">
                   <div className="relative">
                     <Avatar className="w-24 h-24">
                       <AvatarImage src={profile?.avatar_url || ''} />
                       <AvatarFallback className="text-2xl">
                         {profile?.full_name?.charAt(0) || 'A'}
                       </AvatarFallback>
                     </Avatar>
                     <button
                       onClick={() => fileInputRef.current?.click()}
                       disabled={uploading}
                       className="absolute bottom-0 right-0 p-2 bg-primary text-primary-foreground rounded-full shadow-lg"
                     >
                       {uploading ? (
                         <Loader2 className="w-4 h-4 animate-spin" />
                       ) : (
                         <Camera className="w-4 h-4" />
                       )}
                     </button>
                     <input
                       ref={fileInputRef}
                       type="file"
                       accept="image/*"
                       onChange={handleAvatarUpload}
                       className="hidden"
                     />
                   </div>
                   
                   <div className="mt-4 text-center">
                     <div className="flex items-center justify-center gap-2">
                       <h2 className="text-xl font-semibold">{profile?.full_name || 'Advocate'}</h2>
                       {isVerified && (
                         <CheckCircle2 className="w-5 h-5 text-primary" />
                       )}
                     </div>
                     <Badge variant={isVerified ? "default" : "secondary"} className="mt-1">
                       {isVerified ? 'Verified Advocate' : 'Pending Verification'}
                     </Badge>
                   </div>

                   {/* Profile Completion */}
                   <div className="w-full mt-4">
                     <div className="flex justify-between text-sm mb-1">
                       <span className="text-muted-foreground">Profile Completion</span>
                       <span className="font-medium">{profileCompletion()}%</span>
                     </div>
                     <div className="h-2 bg-muted rounded-full overflow-hidden">
                       <div 
                         className="h-full bg-primary transition-all"
                         style={{ width: `${profileCompletion()}%` }}
                       />
                     </div>
                   </div>
                </div>
               </CardContent>
             </Card>

             {/* Profile Details */}
             <Card>
               <CardHeader>
                 <CardTitle className="text-base">Profile Details</CardTitle>
               </CardHeader>
               <CardContent className="space-y-4">
                 <div className="space-y-2">
                   <Label className="flex items-center gap-2">
                     <User className="w-4 h-4" />
                     Full Name
                   </Label>
                   <Input
                     value={profile?.full_name || ''}
                     onChange={(e) => updateProfile.mutate({ full_name: e.target.value })}
                     placeholder="Enter your full name"
                  />
                </div>

                 <div className="space-y-2">
                   <Label className="flex items-center gap-2">
                     <Phone className="w-4 h-4" />
                     Mobile Number
                   </Label>
                   <Input
                     value={profile?.phone_number || ''}
                     disabled
                     className="bg-muted"
                   />
                   <p className="text-xs text-muted-foreground">Cannot be changed</p>
                 </div>

                 <div className="space-y-2">
                   <Label className="flex items-center gap-2">
                     <Mail className="w-4 h-4" />
                     Email (Optional)
                   </Label>
                   <Input
                     type="email"
                     value={profile?.email || ''}
                     onChange={(e) => updateProfile.mutate({ email: e.target.value })}
                     placeholder="Enter your email"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label className="flex items-center gap-2">
                     <FileText className="w-4 h-4" />
                     Enrollment Number (Optional)
                   </Label>
                   <Input
                     value={profile?.enrollment_number || ''}
                     onChange={(e) => updateProfile.mutate({ enrollment_number: e.target.value })}
                     placeholder="D/1234/2020"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label className="flex items-center gap-2">
                     <MapPin className="w-4 h-4" />
                     Address (Optional)
                   </Label>
                   <Textarea
                     value={(profile as Record<string, unknown>)?.address as string || ''}
                     onChange={(e) => updateProfile.mutate({ address: e.target.value })}
                     placeholder="Enter your address"
                     rows={2}
                   />
                 </div>
               </CardContent>
             </Card>

             {/* Security Settings */}
             <Card>
               <CardHeader>
                 <CardTitle className="text-base flex items-center gap-2">
                   <KeyRound className="w-4 h-4" />
                   Security
                 </CardTitle>
               </CardHeader>
               <CardContent className="space-y-3">
                 <Button
                   variant="outline"
                   className="w-full justify-start"
                   onClick={() => setShowChangePassword(true)}
                 >
                   <KeyRound className="w-4 h-4 mr-2" />
                   Change Password
                 </Button>
                 <Button
                   variant="outline"
                   className="w-full justify-start text-destructive hover:text-destructive"
                   onClick={handleLogout}
                 >
                   <LogOut className="w-4 h-4 mr-2" />
                   Logout
                 </Button>
               </CardContent>
             </Card>

             {/* Verified Offer */}
             {isVerified && (
               <Card className="border-primary/50 bg-primary/5">
                 <CardContent className="pt-6">
                   <div className="flex items-start gap-3">
                     <div className="p-2 bg-primary/10 rounded-lg">
                       <CheckCircle2 className="w-6 h-6 text-primary" />
                     </div>
                     <div>
                       <h3 className="font-semibold">Verified Advocate Offer</h3>
                       <p className="text-sm text-muted-foreground">
                         Get 20% off on your first completed work!
                       </p>
                     </div>
                   </div>
                 </CardContent>
               </Card>
             )}
           </TabsContent>

           <TabsContent value="support" className="mt-4">
             <SupportTickets />
           </TabsContent>
         </Tabs>
      </div>

      <ChangePasswordDialog
        open={showChangePassword}
        onOpenChange={setShowChangePassword}
        phoneNumber={profile?.phone_number || ''}
      />
    </BottomNav>
  );
}
