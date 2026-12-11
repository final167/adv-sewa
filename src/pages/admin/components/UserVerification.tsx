import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, X, ExternalLink, User, Eye, ShieldCheck, ShieldX, ShieldAlert, Phone } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activityLog';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';

interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  phone_number: string;
  contact_number?: string | null;
  email: string | null;
  avatar_url: string | null;
  enrollment_number: string | null;
  clerk_id_url: string | null;
  verification_status: string | null;
  created_at?: string | null;
}


interface UserVerificationProps {
  advocates: Profile[];
  clerks: Profile[];
  onRefresh: () => void;
}

export function UserVerification({ advocates, clerks, onRefresh }: UserVerificationProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewingDocument, setViewingDocument] = useState<{ url: string; name: string } | null>(null);

  const handleVerification = async (userId: string, status: 'verified' | 'rejected') => {
    setLoading(userId);
    try {
      const { error } = await backend
        .from('profiles')
        .update({ verification_status: status })
        .eq('user_id', userId);

      if (error) throw error;

      const who = [...advocates, ...clerks].find(u => u.user_id === userId);
      void logActivity('user_' + status, `${who?.full_name || 'User'} (${who?.phone_number || userId}) ${status}`, { type: 'user', id: userId });
      toast.success(`User ${status === 'verified' ? 'verified' : 'rejected'} successfully`);
      onRefresh();
    } catch (error) {
      toast.error('Failed to update verification status');
    } finally {
      setLoading(null);
    }
  };

  const getStatusBadge = (status: string | null) => {
    switch (status) {
      case 'verified':
        return (
          <Badge className="bg-green-500">
            <ShieldCheck className="w-3 h-3 mr-1" />
            Verified
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive">
            <ShieldX className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary">
            <ShieldAlert className="w-3 h-3 mr-1" />
            Pending
          </Badge>
        );
    }
  };

  const renderUserCard = (profile: Profile, isClerk: boolean) => (
    <Card key={profile.id} className="mb-3">
      <CardContent className="pt-4">
        <div className="flex items-start gap-3">
          <Avatar className="w-12 h-12">
            <AvatarImage src={profile.avatar_url || undefined} />
            <AvatarFallback>
              <User className="w-6 h-6" />
            </AvatarFallback>
          </Avatar>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <h4 className="font-medium truncate">
                {isClerk ? '' : 'Adv. '}{profile.full_name || 'No Name'}{isClerk ? ' (Clerk)' : ' (Advocate)'}
              </h4>
              {getStatusBadge(profile.verification_status)}
            </div>
            
            <p className="text-sm text-muted-foreground">{profile.phone_number}</p>
            {profile.created_at && (
              <p className="text-xs text-muted-foreground">Joined {format(new Date(profile.created_at), 'dd MMM yyyy')}</p>
            )}

            {profile.contact_number && (
              <div className="mt-1.5 flex items-center justify-between gap-2 p-2 rounded-md bg-primary/5">
                <div className="flex items-center gap-1.5 text-xs">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  <span className="text-muted-foreground">{isClerk ? 'Clerk' : 'Advocate'} Contact:</span>
                  <span className="font-mono">{profile.contact_number}</span>
                </div>
                <a href={`tel:${profile.contact_number}`}>
                  <Button size="sm" className="h-7 px-2 bg-green-600 hover:bg-green-700 text-xs">
                    <Phone className="w-3 h-3 mr-1" /> Call {isClerk ? 'Clerk' : 'Advocate'}
                  </Button>
                </a>
              </div>
            )}

            {profile.email && (
              <p className="text-sm text-muted-foreground truncate">{profile.email}</p>
            )}

            
            {!isClerk && profile.enrollment_number && (
              <p className="text-sm text-primary mt-1">
                Enrollment: {profile.enrollment_number}
              </p>
            )}
            
            {/* Document Preview - for both clerks and advocates */}
            {profile.clerk_id_url && (
              <div className="mt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setViewingDocument({ 
                    url: profile.clerk_id_url!, 
                    name: profile.full_name || (isClerk ? 'Clerk' : 'Advocate')
                  })}
                  className="text-xs"
                >
                  <Eye className="w-3 h-3 mr-1" />
                  View {isClerk ? 'Clerk ID' : 'Advocate ID'}
                </Button>
              </div>
            )}
            
            {!profile.clerk_id_url && (
              <p className="text-xs text-amber-600 mt-1">
                ⚠️ No ID document uploaded
              </p>
            )}
          </div>
        </div>
        
        {profile.verification_status === 'pending' && (
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              className="flex-1"
              onClick={() => handleVerification(profile.user_id, 'verified')}
              disabled={loading === profile.user_id || !profile.clerk_id_url}
            >
              <Check className="w-4 h-4 mr-1" />
              Verify
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => handleVerification(profile.user_id, 'rejected')}
              disabled={loading === profile.user_id}
            >
              <X className="w-4 h-4 mr-1" />
              Reject
            </Button>
          </div>
        )}
        
        {/* Re-verify option for rejected users */}
        {profile.verification_status === 'rejected' && profile.clerk_id_url && (
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => handleVerification(profile.user_id, 'verified')}
              disabled={loading === profile.user_id}
            >
              <Check className="w-4 h-4 mr-1" />
              Re-verify
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // Search by name / phone / email, newest sign-ups first
  const q = search.trim().toLowerCase();
  const prep = (list: Profile[]) => [...list]
    .filter(u => !q || [u.full_name, u.phone_number, u.contact_number, u.email].some(v => (v ?? '').toLowerCase().includes(q)))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  const shownAdvocates = prep(advocates);
  const shownClerks = prep(clerks);
  const pendingAdvocates = shownAdvocates.filter(a => a.verification_status === 'pending');
  const pendingClerks = shownClerks.filter(c => c.verification_status === 'pending');

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">User Verification</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            id="user-search"
            className="mb-3"
            placeholder="Search name, phone or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Tabs defaultValue="pending" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending">
                Pending ({pendingAdvocates.length + pendingClerks.length})
              </TabsTrigger>
              <TabsTrigger value="advocates">
                Advocates ({advocates.length})
              </TabsTrigger>
              <TabsTrigger value="clerks">
                Clerks ({clerks.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-4">
              {pendingAdvocates.length === 0 && pendingClerks.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No pending verifications
                </p>
              ) : (
                <>
                  {pendingAdvocates.length > 0 && (
                    <div className="mb-4">
                      <h5 className="text-sm font-medium text-muted-foreground mb-2">Advocates</h5>
                      {pendingAdvocates.map(a => renderUserCard(a, false))}
                    </div>
                  )}
                  {pendingClerks.length > 0 && (
                    <div>
                      <h5 className="text-sm font-medium text-muted-foreground mb-2">Clerks</h5>
                      {pendingClerks.map(c => renderUserCard(c, true))}
                    </div>
                  )}
                </>
              )}
            </TabsContent>

            <TabsContent value="advocates" className="mt-4">
              {shownAdvocates.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No advocates found
                </p>
              ) : (
                shownAdvocates.map(a => renderUserCard(a, false))
              )}
            </TabsContent>

            <TabsContent value="clerks" className="mt-4">
              {shownClerks.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No clerks found
                </p>
              ) : (
                shownClerks.map(c => renderUserCard(c, true))
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Document Preview Dialog */}
      <Dialog open={!!viewingDocument} onOpenChange={() => setViewingDocument(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Clerk ID - {viewingDocument?.name}</DialogTitle>
          </DialogHeader>
          <div className="mt-4">
            {viewingDocument?.url && (
              <div className="space-y-4">
                <img 
                  src={viewingDocument.url} 
                  alt="Clerk ID Document"
                  className="w-full max-h-[60vh] object-contain rounded-lg border"
                  onError={(e) => {
                    // If image fails to load, show as link
                    e.currentTarget.style.display = 'none';
                    const parent = e.currentTarget.parentElement;
                    if (parent) {
                      const fallback = document.createElement('div');
                      fallback.className = 'text-center py-8';
                      fallback.innerHTML = `
                        <p class="text-muted-foreground mb-4">Unable to preview document</p>
                        <a href="${viewingDocument.url}" target="_blank" rel="noopener noreferrer" 
                           class="text-primary underline">Open in new tab</a>
                      `;
                      parent.appendChild(fallback);
                    }
                  }}
                />
                <div className="flex justify-center">
                  <a 
                    href={viewingDocument.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-sm text-primary flex items-center gap-1 hover:underline"
                  >
                    Open in new tab <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
