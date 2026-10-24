import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { User, Session } from '@supabase/supabase-js';
import { signOutFirebase } from '@/integrations/firebase/auth';

type AppRole = 'advocate' | 'clerk' | 'admin';

interface UserProfile {
  full_name: string | null;
  phone_number: string;
  verification_status: string | null;
  avatar_url: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  profile: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up auth state listener BEFORE checking session
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          setLoading(true);
          // Fetch user role and profile together
          setTimeout(async () => {
            const [roleResult, profileResult] = await Promise.all([
              supabase.from('user_roles').select('role').eq('user_id', session.user.id).maybeSingle(),
              supabase.from('profiles').select('full_name, phone_number, verification_status, avatar_url').eq('user_id', session.user.id).maybeSingle(),
            ]);
            setRole(roleResult.data?.role as AppRole ?? null);
            if (profileResult.data) setProfile(profileResult.data);
            setLoading(false);
          }, 0);
        } else {
          setRole(null);
          setProfile(null);
          setLoading(false);
        }
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        Promise.all([
          supabase.from('user_roles').select('role').eq('user_id', session.user.id).maybeSingle(),
          supabase.from('profiles').select('full_name, phone_number, verification_status, avatar_url').eq('user_id', session.user.id).maybeSingle(),
        ]).then(([roleResult, profileResult]) => {
          setRole(roleResult.data?.role as AppRole ?? null);
          if (profileResult.data) setProfile(profileResult.data);
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const refreshProfile = async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('full_name, phone_number, verification_status, avatar_url').eq('user_id', user.id).maybeSingle();
    if (data) setProfile(data);
  };

  const signOut = async () => {
    try { await signOutFirebase(); } catch { /* ignore */ }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, role, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
