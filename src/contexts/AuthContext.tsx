import {
  onAuthStateChanged,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  auth,
  db,
  extractFriendlyErrorMessage,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../lib/firebase';
import { ensureUserProfile, verifyAdminAccess } from '../services/campusService';
import type { UserProfile } from '../types/campus';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  authError: string | null;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserSession = useCallback(async (user: FirebaseUser) => {
    setAuthError(null);
    try {
      const adminAuthorized = await verifyAdminAccess(user);
      setIsAdmin(adminAuthorized);
      const userProfile = await ensureUserProfile(user, adminAuthorized);
      setProfile(userProfile);
    } catch (error) {
      setAuthError(extractFriendlyErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    let profileUnsubscribe: (() => void) | null = null;

    const authUnsubscribe = onAuthStateChanged(auth, async (user) => {
      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setAuthError(null);
        setAuthReady(true);
        return;
      }

      await syncUserSession(user);
      setAuthReady(true);

      // Keep own profile synced (e.g. account suspension or admin role change)
      profileUnsubscribe = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          }
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          } catch (wrapped) {
            setAuthError(extractFriendlyErrorMessage(wrapped));
          }
        }
      );
    });

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
    };
  }, [syncUserSession]);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      await syncUserSession(firebaseUser);
    }
  }, [firebaseUser, syncUserSession]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        isAdmin,
        authReady,
        authError,
        signOutUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
