// Optional Firebase auth context.
// NOT mounted in App.tsx yet — kept ready so the existing UI / Supabase auth
// remain untouched. When migrating, wrap the app with <FirebaseAuthProvider />
// and consume `useFirebaseAuth()` in components.

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import { subscribeToAuthChanges } from './auth';
import { isFirebaseConfigured } from './config';

interface FirebaseAuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | undefined>(
  undefined
);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    const unsub = subscribeToAuthChanges((u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return (
    <FirebaseAuthContext.Provider
      value={{ user, loading, configured: isFirebaseConfigured }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error(
      'useFirebaseAuth must be used inside <FirebaseAuthProvider />'
    );
  }
  return ctx;
}
