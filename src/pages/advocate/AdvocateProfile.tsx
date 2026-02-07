import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import ChangePasswordDialog from '@/components/auth/ChangePasswordDialog';
import { SupportTickets } from '@/components/support/SupportTickets';
import { CustomerCarePhone } from '@/components/support/CustomerCarePhone';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from 'sonner';
import { User, Mail, Phone, FileText, Camera, LogOut, CheckCircle2, Loader2, KeyRound, MapPin, MessageSquare, Pencil, Save, X, Shield, Upload, Clock, XCircle } from 'lucide-react';

export default function AdvocateProfile() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'avatar' | 'id' | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    full_name: '',
    email: '',
    enrollment_number: '',
    address: '',
  });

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

  // Initialize edit form when profile loads
  useEffect(() => {
    if (profile) {
      setEditForm({
        full_name: profile.full_name || '',
        email: profile.email || '',
        enrollment_number: profile.enrollment_number || '',
        address: (profile as Record<string, unknown>)?.address as string || '',
      });
    }
  }, [profile]);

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
      setIsEditing(false);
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

  const handleSaveProfile = () => {
    updateProfile.mutate(editForm);
  };

  const handleCancelEdit = () => {
    if (profile) {
      setEditForm({
        full_name: profile.full_name || '',
        email: profile.email || '',
        enrollment_number: profile.enrollment_number || '',
        address: (profile as Record<string, unknown>)?.address as string || '',
      });
    }
    setIsEditing(false);
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const profileCompletion = () => {
    let completed = 0;
    const total = 4;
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
      <div className="p-4 max-w-md mx-auto space-y-4 animate-fade-in">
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

          <TabsContent value="profile" className="space-y-4 mt-4 animate-slide-up">
            {/* Avatar & Name */}
            <Card className="shadow-sm">
              <CardContent className="pt-6">
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <Avatar className="w-24 h-24 shadow-md">
                      <AvatarImage src={profile?.avatar_url || ''} />
                      <AvatarFallback className="text-2xl bg-primary/10">
                        {profile?.full_name?.charAt(0) || 'A'}
                      </AvatarFallback>
                    </Avatar>
                    <button
                      onClick={() => fileInputRef.current?.click()}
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
            <Card className="shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-base">Profile Details</CardTitle>
                  {!isEditing ? (
                    <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                      <Pencil className="w-4 h-4 mr-1" />
                      Edit
                    </Button>
                  ) : (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={handleCancelEdit}>
                        <X className="w-4 h-4" />
                      </Button>
                      <Button size="sm" onClick={handleSaveProfile} disabled={updateProfile.isPending}>
                        <Save className="w-4 h-4 mr-1" />
                        Save
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Full Name
                  </Label>
                  <Input
                    value={isEditing ? editForm.full_name : (profile?.full_name || '')}
                    onChange={(e) => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
                    placeholder="Enter your full name"
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-muted/50' : ''}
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
                    value={isEditing ? editForm.email : (profile?.email || '')}
                    onChange={(e) => setEditForm(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="Enter your email"
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-muted/50' : ''}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Enrollment Number (Optional)
                  </Label>
                  <Input
                    value={isEditing ? editForm.enrollment_number : (profile?.enrollment_number || '')}
                    onChange={(e) => setEditForm(prev => ({ ...prev, enrollment_number: e.target.value }))}
                    placeholder="D/1234/2020"
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-muted/50' : ''}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    Address (Optional)
                  </Label>
                  <Textarea
                    value={isEditing ? editForm.address : ((profile as Record<string, unknown>)?.address as string || '')}
                    onChange={(e) => setEditForm(prev => ({ ...prev, address: e.target.value }))}
                    placeholder="Enter your address"
                    rows={2}
                    disabled={!isEditing}
                    className={!isEditing ? 'bg-muted/50' : ''}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Advocate ID Verification */}
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Shield className="w-4 h-4" />
                  Advocate ID Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {profile?.clerk_id_url ? (
                  <div className="space-y-3">
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground mb-2">Uploaded Document</p>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">ID Document</span>
                        <Badge variant={isVerified ? "default" : profile?.verification_status === 'rejected' ? "destructive" : "secondary"}>
                          {isVerified ? (
                            <><CheckCircle2 className="w-3 h-3 mr-1" />Verified</>
                          ) : profile?.verification_status === 'rejected' ? (
                            <><XCircle className="w-3 h-3 mr-1" />Rejected</>
                          ) : (
                            <><Clock className="w-3 h-3 mr-1" />Pending</>
                          )}
                        </Badge>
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
                      Upload your Advocate ID to get verified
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
            <Card className="shadow-sm">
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
              <Card className="border-primary/50 bg-primary/5 shadow-sm">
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

          <TabsContent value="support" className="mt-4 space-y-4 animate-slide-up">
            <CustomerCarePhone />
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
