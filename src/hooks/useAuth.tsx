import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/integrations/firebase/config';
import { signOutFirebase } from '@/integrations/firebase/auth';
import { setBackendContext } from '@/integrations/firebase/backend';
import type { AppRole } from '@/integrations/firebase/types';

interface UserProfile {
  full_name: string | null;
  phone_number: string;
  verification_status: string | null;
  avatar_url: string | null;
}

/** Minimal user shape the app pages rely on (`user.id` is the Firebase uid). */
export interface AppUser {
  id: string;
  email: string | null;
  user_metadata: { full_name?: string | null };
}

interface AuthContextType {
  user: AppUser | null;
  session: { user: AppUser } | null;
  role: AppRole | null;
  profile: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Lets login screens wait until the provider has loaded the role for a uid
// (so route guards do not bounce a freshly signed-in admin).
let loadedUid: string | null = null;
const waiters = new Set<() => void>();

export function waitForIdentity(uid: string, timeoutMs = 6000): Promise<void> {
  if (loadedUid === uid) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { waiters.delete(check); clearTimeout(timer); resolve(); };
    const check = () => { if (loadedUid === uid) done(); };
    const timer = setTimeout(done, timeoutMs);
    waiters.add(check);
  });
}

async function loadIdentity(fb: FirebaseUser): Promise<{ role: AppRole | null; profile: UserProfile | null }> {
  if (!db) return { role: null, profile: null };
  const [adminSnap, userSnap] = await Promise.all([
    getDoc(doc(db, 'admins', fb.uid)).catch(() => null),
    getDoc(doc(db, 'users', fb.uid)).catch(() => null),
  ]);
  const data = userSnap && userSnap.exists() ? userSnap.data() : null;
  const isAdmin = !!adminSnap && adminSnap.exists();
  const role: AppRole | null = isAdmin ? 'admin' : ((data?.role as AppRole | undefined) ?? null);
  const profile: UserProfile | null = data
    ? {
        full_name: data.fullName ?? null,
        phone_number: data.mobileNumber ?? '',
        verification_status: data.verificationStatus ?? 'pending',
        avatar_url: data.avatarUrl ?? null,
      }
    : null;
  return { role, profile };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (fb) => {
      if (!fb) {
        loadedUid = null;
        setBackendContext(null, null);
        setUser(null);
        setRole(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const appUser: AppUser = {
        id: fb.uid,
        email: fb.email,
        user_metadata: { full_name: fb.displayName },
      };
      const identity = await loadIdentity(fb);
      if (cancelled) return;
      setBackendContext(fb.uid, identity.role);
      setUser(appUser);
      setRole(identity.role);
      setProfile(identity.profile);
      setLoading(false);
      loadedUid = fb.uid;
      waiters.forEach((fn) => fn());
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    if (!user || !db) return;
    const snap = await getDoc(doc(db, 'users', user.id)).catch(() => null);
    if (snap && snap.exists()) {
      const d = snap.data();
      setProfile({
        full_name: d.fullName ?? null,
        phone_number: d.mobileNumber ?? '',
        verification_status: d.verificationStatus ?? 'pending',
        avatar_url: d.avatarUrl ?? null,
      });
    }
  };

  const signOut = async () => {
    try { await signOutFirebase(); } catch { /* ignore */ }
    loadedUid = null;
    setBackendContext(null, null);
    setUser(null);
    setRole(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, session: user ? { user } : null, role, profile, loading, signOut, refreshProfile }}
    >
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
