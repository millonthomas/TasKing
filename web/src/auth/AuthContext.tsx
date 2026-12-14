import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User
} from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { firebaseServices } from '../config/firebase';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  isLocalDemo: boolean;
}

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signInLocalAccount: (email: string, displayName: string) => void;
  logout: () => Promise<void>;
}

const LOCAL_SESSION_KEY = 'tasking_v1:active_local_user';
const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Input: firebaseUser - Firebase Auth User instance.
 * Output: Normalized AppUser object.
 * Goal: Map Firebase user profile into the application's uniform identity model.
 */
function mapFirebaseUser(firebaseUser: User): AppUser {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? '',
    displayName: firebaseUser.displayName ?? 'Utilisateur Google',
    photoURL: firebaseUser.photoURL,
    isLocalDemo: false
  };
}

/**
 * Input: children - React subtree.
 * Output: AuthContext provider managing Google Sign-In and isolated local demo accounts.
 * Goal: Enforce mandatory account authentication and strict data isolation per Google account.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseServices.isConfigured && firebaseServices.auth) {
      return onAuthStateChanged(firebaseServices.auth, (firebaseUser) => {
        setUser(firebaseUser ? mapFirebaseUser(firebaseUser) : null);
        setLoading(false);
      });
    }

    try {
      const saved = window.localStorage.getItem(LOCAL_SESSION_KEY);
      if (saved) {
        setUser(JSON.parse(saved) as AppUser);
      }
    } catch {
      window.localStorage.removeItem(LOCAL_SESSION_KEY);
    }
    setLoading(false);
    return undefined;
  }, []);

  async function signInWithGoogle(): Promise<void> {
    setError(null);
    if (firebaseServices.isConfigured && firebaseServices.auth && firebaseServices.googleProvider) {
      try {
        await signInWithPopup(firebaseServices.auth, firebaseServices.googleProvider);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Échec de la connexion Google.');
      }
      return;
    }
    signInLocalAccount('millon.thomas28@gmail.com', 'Thomas');
  }

  function signInLocalAccount(email: string, displayName: string): void {
    const cleanEmail = email.trim().toLowerCase();
    const uid = `local_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
    const localUser: AppUser = {
      uid,
      email: cleanEmail,
      displayName: displayName.trim() || cleanEmail.split('@')[0],
      photoURL: null,
      isLocalDemo: true
    };
    window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(localUser));
    setUser(localUser);
  }

  async function logout(): Promise<void> {
    if (firebaseServices.isConfigured && firebaseServices.auth) {
      await signOut(firebaseServices.auth);
    }
    window.localStorage.removeItem(LOCAL_SESSION_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, error, signInWithGoogle, signInLocalAccount, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Input: None.
 * Output: Active AuthContextValue.
 * Goal: Provide safe typed access to authentication state and actions in components.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
