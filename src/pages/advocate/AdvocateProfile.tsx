import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';
import { useAuth } from '@/hooks/useAuth';
import { useFirebaseAuth } from '@/integrations/firebase/useFirebaseAuth';
import { getUserProfile, updateUserProfile } from '@/integrations/firebase/userProfile';
import { mapFirebaseProfileToUi, mapUiUpdatesToFirebase, type ProfileRecord } from '@/lib/profileMapping';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import ChangePasswordDialog from '@/components/auth/ChangePasswordDialog';
import { CustomerCarePhone } from '@/components/support/CustomerCarePhone';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AnimatedCard } from '@/components/ui/animated-card';
import { toast } from 'sonner';
import { User, Mail, Phone, FileText, Camera, LogOut, CheckCircle2, Loader2, KeyRound, MapPin, MessageSquare, Pencil, Save, X, Shield, Upload, Clock, XCircle, Trash2 } from 'lucide-react';
import { ImageCropDialog } from '@/components/profile/ImageCropDialog';
import { DeleteAccountDialog } from '@/components/profile/DeleteAccountDialog';
import { InviteCard } from '@/components/profile/InviteCard';

export default function AdvocateProfile() {
  const navigate = useNavigate();
  const { user, signOut, refreshProfile } = useAuth();
  const { user: firebaseUser, loading: firebaseAuthLoading } = useFirebaseAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'avatar' | 'id' | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ full_name: '', email: '', enrollment_number: '', address: '', contact_number: '' });
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [cropUploading, setCropUploading] = useState(false);
  const activeProfileId = firebaseUser?.uid ?? user?.id;

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', activeProfileId],
    queryFn: async () => {
      if (firebaseUser) {
        const data = await getUserProfile(firebaseUser.uid);
        const firebaseProfile = mapFirebaseProfileToUi(data, {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName,
          email: firebaseUser.email,
        });
        if (!user?.id) return firebaseProfile;
        const { data: cloudProfile } = await backend.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
        return {
          ...(cloudProfile as ProfileRecord | null),
          ...firebaseProfile,
          phone_number: firebaseProfile.phone_number || (cloudProfile as ProfileRecord | null)?.phone_number || null,
          contact_number: firebaseProfile.contact_number || (cloudProfile as ProfileRecord | null)?.contact_number || null,
        };
      }
      const { data, error } = await backend.from('profiles').select('*').eq('user_id', user?.id).maybeSingle();
      if (error) throw error;
      if (!data) {
        const { data: created, error: createError } = await backend.rpc('ensure_profile_for_current_user' as never, {
          p_full_name: user?.user_metadata?.full_name || null,
          p_email: user?.email || null,
          p_contact_number: null,
        } as never);
        if (createError) throw createError;
        return created;
      }
      return data as ProfileRecord;
    },
    enabled: !!activeProfileId && !firebaseAuthLoading,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (profile && !isEditing) {
      const p = profile as Record<string, unknown>;
      setEditForm({
        full_name: (p.full_name as string) || '', email: (p.email as string) || '',
        enrollment_number: (p.enrollment_number as string) || '',
        address: (p.address as string) || '',
        contact_number: (p.contact_number as string) || '',
      });
    }
  }, [profile, isEditing]);


  const updateProfile = useMutation({
    mutationFn: async (updates: Record<string, unknown>) => {
      if (firebaseUser) {
        const saved = await updateUserProfile(firebaseUser.uid, mapUiUpdatesToFirebase(updates));
        if (user?.id) {
          await backend.from('profiles').update(updates).eq('user_id', user.id);
        }
        const firebaseProfile = mapFirebaseProfileToUi(saved, {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName,
          email: firebaseUser.email,
        });
        return { ...profile, ...firebaseProfile };
      }
      if (!user) throw new Error('Your session could not be verified.');
      const { error: ensureError } = await backend.rpc('ensure_profile_for_current_user' as never, {
        p_full_name: (updates.full_name as string | null) || null,
        p_email: (updates.email as string | null) || user.email || null,
        p_contact_number: (updates.contact_number as string | null) || null,
      } as never);
      if (ensureError) throw ensureError;
      const { data, error } = await backend.from('profiles').update(updates).eq('user_id', user.id).select('*').single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => { queryClient.setQueryData(['profile', activeProfileId], data); if (user) refreshProfile(); toast.success('Profile updated'); setIsEditing(false); },
    onError: (error: Error) => { toast.error(error.message); },
  });

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropImageSrc(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCroppedUpload = async (blob: Blob) => {
    if (!user) return;
    setCropUploading(true);
    try {
      const filePath = `${user.id}/${Date.now()}.jpg`;
      const { error: uploadError } = await backend.storage.from('avatars').upload(filePath, blob, { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = backend.storage.from('avatars').getPublicUrl(filePath);
      await updateProfile.mutateAsync({ avatar_url: publicUrl });
      setCropImageSrc(null);
    } catch (error: unknown) { toast.error(error instanceof Error ? error.message : 'Upload failed'); }
    finally { setCropUploading(false); }
  };

  const handleIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !user) return;
    setUploading('id');
    try {
      const filePath = `${user.id}/${Date.now()}.${file.name.split('.').pop()}`;
      const { error: uploadError } = await backend.storage.from('clerk-ids').upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = backend.storage.from('clerk-ids').getPublicUrl(filePath);
      // Only send the status when it really changes (a rejected user re-submitting)
      await updateProfile.mutateAsync({
        clerk_id_url: publicUrl,
        ...(profile?.verification_status && profile.verification_status !== 'pending' ? { verification_status: 'pending' } : {}),
      });
      toast.success('ID uploaded! Verification pending.');
    } catch (error: unknown) { toast.error(error instanceof Error ? error.message : 'Upload failed'); }
    finally { setUploading(null); }
  };

  const handleSaveProfile = () => {
    const trimmedContact = editForm.contact_number.trim();
    if (trimmedContact && !/^\d{10}$/.test(trimmedContact)) {
      toast.error('Please enter a valid 10-digit mobile number.');
      return;
    }
    const trimmedEmail = editForm.email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      toast.error('Please enter a valid email address.');
      return;
    }
    // Normalize empty strings → null so DB CHECK constraints don't reject the update
    const payload: Record<string, unknown> = {
      full_name: editForm.full_name.trim() || null,
      email: trimmedEmail || null,
      enrollment_number: editForm.enrollment_number.trim() || null,
      address: editForm.address.trim() || null,
      contact_number: trimmedContact || null,
    };
    updateProfile.mutate(payload);
  };
  const handleCancelEdit = () => {
    if (profile) {
      const p = profile as Record<string, unknown>;
      setEditForm({
        full_name: (p.full_name as string) || '',
        email: (p.email as string) || '',
        enrollment_number: (p.enrollment_number as string) || '',
        address: (p.address as string) || '',
        contact_number: (p.contact_number as string) || '',
      });
    }
    setIsEditing(false);
  };

  const handleLogout = async () => { await signOut(); navigate('/login', { replace: true }); };

  const profileCompletion = () => {
    let completed = 0;
    if (profile?.full_name) completed++;
    if (profile?.phone_number) completed++;
    if (profile?.email) completed++;
    if (profile?.enrollment_number) completed++;
    return Math.round((completed / 4) * 100);
  };

  const isVerified = profile?.verification_status === 'verified';

  if (isLoading) {
    return (<BottomNav><div className="flex items-center justify-center min-h-[50vh]"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div></BottomNav>);
  }

  return (
    <BottomNav>
      <NativeHeader 
        title="Profile" 
        rightAction={
          <Button variant="ghost" size="icon" onClick={handleLogout} className="text-primary-foreground hover:bg-primary-foreground/10">
            <LogOut className="w-5 h-5" />
          </Button>
        }
      />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4 animate-fade-in">
        <Tabs defaultValue="profile" className="w-full">
          <TabsList className="grid w-full grid-cols-2 rounded-2xl h-10">
            <TabsTrigger value="profile" className="rounded-xl"><User className="w-4 h-4 mr-1" />Profile</TabsTrigger>
            <TabsTrigger value="support" className="rounded-xl"><MessageSquare className="w-4 h-4 mr-1" />Support</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-4 mt-4 animate-slide-up">
            {/* Avatar Card with gradient bg */}
            <AnimatedCard index={0}>
              <Card className="overflow-hidden">
                <div className="h-20 bg-gradient-to-br from-primary to-primary/70" />
                <CardContent className="pt-0 -mt-12">
                  <div className="flex flex-col items-center">
                    <div className="relative">
                      <Avatar className="w-24 h-24 border-4 border-card shadow-lg">
                        <AvatarImage src={profile?.avatar_url || ''} />
                        <AvatarFallback className="text-2xl bg-primary/10 text-primary font-bold">
                          {profile?.full_name?.charAt(0) || 'A'}
                        </AvatarFallback>
                      </Avatar>
                      <button onClick={() => fileInputRef.current?.click()} disabled={!!uploading || cropUploading}
                        className="absolute bottom-0 right-0 p-2 bg-primary text-primary-foreground rounded-full shadow-lg active:scale-95 transition-transform">
                        {cropUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                      </button>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarSelect} className="hidden" />
                    </div>
                    <div className="mt-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <h2 className="text-lg font-semibold">{profile?.full_name || 'Advocate'}</h2>
                        {isVerified && <CheckCircle2 className="w-5 h-5 text-primary" />}
                      </div>
                      <Badge className={`mt-1.5 border-0 ${isVerified ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'}`}>
                        {isVerified ? 'Verified Advocate' : 'Pending Verification'}
                      </Badge>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full mt-4">
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-muted-foreground">Profile Completion</span>
                        <span className="font-semibold">{profileCompletion()}%</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${profileCompletion()}%` }} />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </AnimatedCard>

            <InviteCard />

            {/* Profile Details */}
            <AnimatedCard index={1}>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <CardTitle>Profile Details</CardTitle>
                    {!isEditing ? (
                      <Button variant="outline" size="sm" onClick={() => setIsEditing(true)} className="h-8 rounded-xl">
                        <Pencil className="w-3.5 h-3.5 mr-1" />Edit
                      </Button>
                    ) : (
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={handleCancelEdit} className="h-8 w-8 p-0 rounded-xl"><X className="w-4 h-4" /></Button>
                        <Button size="sm" onClick={handleSaveProfile} disabled={updateProfile.isPending} className="h-8 rounded-xl">
                          <Save className="w-3.5 h-3.5 mr-1" />Save
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2 text-[13px]"><User className="w-3.5 h-3.5" />Full Name</Label>
                    <Input value={isEditing ? editForm.full_name : (profile?.full_name || '')} onChange={(e) => setEditForm(prev => ({ ...prev, full_name: e.target.value }))} placeholder="Enter your full name" disabled={!isEditing} className={!isEditing ? 'bg-muted' : ''} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2 text-[13px]"><Phone className="w-3.5 h-3.5" />Mobile Number</Label>
                    <Input value={profile?.phone_number || ''} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-1.5">

                    <Label className="flex items-center gap-2 text-[13px]">
                      <Phone className="w-3.5 h-3.5" />Contact Number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={isEditing ? editForm.contact_number : ((profile as Record<string, unknown>)?.contact_number as string || '')}
                      onChange={(e) => setEditForm(prev => ({ ...prev, contact_number: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="10-digit mobile number"
                      disabled={!isEditing}
                      className={!isEditing ? 'bg-muted' : ''}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2 text-[13px]"><Mail className="w-3.5 h-3.5" />Email (Optional)</Label>
                    <Input type="email" value={isEditing ? editForm.email : (profile?.email || '')} onChange={(e) => setEditForm(prev => ({ ...prev, email: e.target.value }))} placeholder="Enter your email" disabled={!isEditing} className={!isEditing ? 'bg-muted' : ''} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2 text-[13px]"><FileText className="w-3.5 h-3.5" />Enrollment Number (Optional)</Label>
                    <Input value={isEditing ? editForm.enrollment_number : (profile?.enrollment_number || '')} onChange={(e) => setEditForm(prev => ({ ...prev, enrollment_number: e.target.value }))} placeholder="D/1234/2020" disabled={!isEditing} className={!isEditing ? 'bg-muted' : ''} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2 text-[13px]"><MapPin className="w-3.5 h-3.5" />Address (Optional)</Label>
                    <Textarea value={isEditing ? editForm.address : ((profile as Record<string, unknown>)?.address as string || '')} onChange={(e) => setEditForm(prev => ({ ...prev, address: e.target.value }))} placeholder="Enter your address" rows={2} disabled={!isEditing} className={`rounded-2xl ${!isEditing ? 'bg-muted' : ''}`} />
                  </div>
                </CardContent>
              </Card>
            </AnimatedCard>

            {/* ID Verification */}
            <AnimatedCard index={2}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center"><Shield className="w-4 h-4 text-primary" /></div>
                    Advocate ID Verification
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {profile?.clerk_id_url ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-muted rounded-2xl">
                        <p className="text-xs text-muted-foreground mb-2">Uploaded Document</p>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">ID Document</span>
                          <Badge className={`border-0 ${isVerified ? 'bg-success/10 text-success' : profile?.verification_status === 'rejected' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>
                            {isVerified ? <><CheckCircle2 className="w-3 h-3 mr-1" />Verified</> : profile?.verification_status === 'rejected' ? <><XCircle className="w-3 h-3 mr-1" />Rejected</> : <><Clock className="w-3 h-3 mr-1" />Pending</>}
                          </Badge>
                        </div>
                      </div>
                      {profile.verification_status === 'rejected' && (
                        <Button variant="outline" onClick={() => idInputRef.current?.click()} disabled={!!uploading} className="w-full">
                          <Upload className="w-4 h-4 mr-2" />Re-upload ID
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-6">
                      <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
                        <Shield className="w-8 h-8 text-muted-foreground" />
                      </div>
                      <p className="text-sm text-muted-foreground mb-4">Upload your Advocate ID to get verified</p>
                      <Button onClick={() => idInputRef.current?.click()} disabled={!!uploading} className="w-full">
                        {uploading === 'id' ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Uploading...</> : <><Upload className="w-4 h-4 mr-2" />Upload ID Document</>}
                      </Button>
                    </div>
                  )}
                  <input ref={idInputRef} type="file" accept="image/*,.pdf" onChange={handleIdUpload} className="hidden" />
                </CardContent>
              </Card>
            </AnimatedCard>

            {/* Security */}
            <AnimatedCard index={3}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center"><KeyRound className="w-4 h-4 text-primary" /></div>
                    Security
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Button variant="outline" className="w-full justify-start" onClick={() => setShowChangePassword(true)}>
                    <KeyRound className="w-4 h-4 mr-2" />Change Password
                  </Button>
                  <Button variant="outline" className="w-full justify-start text-destructive hover:text-destructive" onClick={handleLogout}>
                    <LogOut className="w-4 h-4 mr-2" />Logout
                  </Button>
                  <Button variant="outline" className="w-full justify-start text-destructive hover:text-destructive border-destructive/30" onClick={() => setShowDeleteAccount(true)}>
                    <Trash2 className="w-4 h-4 mr-2" />Delete Account
                  </Button>
                </CardContent>
              </Card>
            </AnimatedCard>

            {isVerified && (
              <AnimatedCard index={4}>
                <Card className="bg-primary/5">
                  <CardContent className="py-5">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-[15px]">Verified Advocate Offer</h3>
                        <p className="text-sm text-muted-foreground mt-0.5">Get 20% off on your first completed work!</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </AnimatedCard>
            )}
          </TabsContent>

          <TabsContent value="support" className="mt-4 space-y-4 animate-slide-up">
            <CustomerCarePhone />
            
            {/* Terms & Conditions link */}
            <Card>
              <CardContent className="py-3">
                <button
                  onClick={() => navigate('/terms')}
                  className="w-full flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-muted-foreground" />
                    <span>Terms & Conditions</span>
                  </div>
                  <span className="text-muted-foreground text-xs">View →</span>
                </button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <ChangePasswordDialog open={showChangePassword} onOpenChange={setShowChangePassword} phoneNumber={profile?.phone_number || ''} />
      <DeleteAccountDialog open={showDeleteAccount} onOpenChange={setShowDeleteAccount} />
      {cropImageSrc && (
        <ImageCropDialog open={!!cropImageSrc} onOpenChange={(o) => !o && setCropImageSrc(null)} imageSrc={cropImageSrc} onConfirm={handleCroppedUpload} uploading={cropUploading} />
      )}
    </BottomNav>
  );
}