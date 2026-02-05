import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import ChangePasswordDialog from '@/components/auth/ChangePasswordDialog';
 import { ClerkPaymentDetails } from '@/components/clerk/ClerkPaymentDetails';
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
 import { User, Phone, Camera, LogOut, Shield, Upload, Loader2, CheckCircle2, Clock, XCircle, KeyRound, Mail, MapPin, CreditCard, MessageSquare } from 'lucide-react';

export default function ClerkProfile() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const idInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'avatar' | 'id' | null>(null);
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

    setUploading('avatar');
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
      setUploading(null);
    }
  };

  const handleIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading('id');
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('clerk-ids')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('clerk-ids')
        .getPublicUrl(filePath);

      await updateProfile.mutateAsync({ 
        clerk_id_url: publicUrl,
        verification_status: 'pending'
      });
      
      toast.success('ID uploaded! Verification pending.');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Upload failed';
      toast.error(msg);
    } finally {
      setUploading(null);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const getVerificationBadge = () => {
    switch (profile?.verification_status) {
      case 'verified':
        return (
          <Badge className="bg-green-100 text-green-800">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Verified
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary">
            <Clock className="w-3 h-3 mr-1" />
            Pending
          </Badge>
        );
    }
  };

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
           <TabsList className="grid w-full grid-cols-3">
             <TabsTrigger value="profile">
               <User className="w-4 h-4 mr-1" />
               Profile
             </TabsTrigger>
             <TabsTrigger value="payment">
               <CreditCard className="w-4 h-4 mr-1" />
               Payment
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
                         {profile?.full_name?.charAt(0) || 'C'}
                       </AvatarFallback>
                     </Avatar>
                     <button
                       onClick={() => avatarInputRef.current?.click()}
                       disabled={!!uploading}
                       className="absolute bottom-0 right-0 p-2 bg-primary text-primary-foreground rounded-full shadow-lg"
                     >
                       {uploading === 'avatar' ? (
                         <Loader2 className="w-4 h-4 animate-spin" />
                       ) : (
                         <Camera className="w-4 h-4" />
                       )}
                     </button>
                     <input
                       ref={avatarInputRef}
                       type="file"
                       accept="image/*"
                       onChange={handleAvatarUpload}
                       className="hidden"
                     />
                   </div>
                   
                   <div className="mt-4 text-center">
                     <h2 className="text-xl font-semibold">{profile?.full_name || 'Clerk'}</h2>
                     <div className="mt-2">{getVerificationBadge()}</div>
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

             {/* Clerk ID Verification */}
             <Card>
               <CardHeader>
                 <CardTitle className="text-base flex items-center gap-2">
                   <Shield className="w-4 h-4" />
                   Clerk ID / Court Pass
                 </CardTitle>
               </CardHeader>
               <CardContent className="space-y-4">
                 {profile?.clerk_id_url ? (
                   <div className="space-y-3">
                     <div className="p-3 bg-muted rounded-lg">
                       <p className="text-sm text-muted-foreground mb-2">Uploaded Document</p>
                       <div className="flex items-center justify-between">
                         <span className="text-sm font-medium">ID Document</span>
                         {getVerificationBadge()}
                       </div>
                     </div>
                     {profile.verification_status === 'rejected' && (
                       <Button 
                         variant="outline" 
                         onClick={() => idInputRef.current?.click()}
                         disabled={!!uploading}
                         className="w-full"
                       >
                         <Upload className="w-4 h-4 mr-2" />
                         Re-upload ID
                       </Button>
                     )}
                  </div>
                 ) : (
                   <div className="text-center py-4">
                     <Shield className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                     <p className="text-sm text-muted-foreground mb-4">
                       Upload your Clerk ID or Court Pass to get verified
                     </p>
                     <Button 
                       onClick={() => idInputRef.current?.click()}
                       disabled={!!uploading}
                     >
                       {uploading === 'id' ? (
                         <>
                           <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                           Uploading...
                         </>
                       ) : (
                         <>
                           <Upload className="w-4 h-4 mr-2" />
                           Upload ID Document
                         </>
                       )}
                     </Button>
                   </div>
                 )}
                 <input
                   ref={idInputRef}
                   type="file"
                   accept="image/*,.pdf"
                   onChange={handleIdUpload}
                   className="hidden"
                 />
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

             <p className="text-xs text-center text-muted-foreground">
               Only verified clerks will receive task assignments from admin.
             </p>
           </TabsContent>

           <TabsContent value="payment" className="mt-4">
             <ClerkPaymentDetails />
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
