import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';
import { UserProfile, UserRole } from '../types';

const BOOTSTRAPPED_ADMIN_EMAIL = 'harishalapakam20@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileReady: boolean;
  allUsers: UserProfile[];
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUsers: () => Promise<void>;
  updateOwnPreferences: (updates: Partial<Pick<UserProfile, 'displayName' | 'organization' | 'notifyCritical' | 'notifyLowStock' | 'notifyMissions'>>) => Promise<void>;
  updateUserRole: (targetUid: string, newRole: UserRole) => Promise<void>;
  isAdmin: boolean;
  canManageDisasters: boolean;
  canManageInventory: boolean;
  canManageFleet: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureUserProfile = useCallback(async (firebaseUser: User): Promise<UserProfile> => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        return snap.data() as UserProfile;
      }

      const isBootstrapped =
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified;
      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || 'operator@resq.local').slice(0, 200),
        displayName: (
          firebaseUser.displayName?.trim() ||
          firebaseUser.email?.split('@')[0] ||
          'RESQ Operator'
        ).slice(0, 120),
        role: isBootstrapped ? 'Administrator' : 'Viewer',
        organization: 'RESQ AI Regional Command',
        notifyCritical: true,
        notifyLowStock: true,
        notifyMissions: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      return newProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  const refreshUsers = useCallback(async () => {
    if (!auth.currentUser || profile?.role !== 'Administrator') return;
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(50)));
      setAllUsers(snap.docs.map((d) => d.data() as UserProfile));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  }, [profile?.role]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setAuthError(null);
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setProfile(null);
        setAllUsers([]);
        setProfileReady(true);
        return;
      }

      setProfileReady(false);
      try {
        const loadedProfile = await ensureUserProfile(firebaseUser);
        setProfile(loadedProfile);
        setProfileReady(true);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load user profile.');
        setProfileReady(true);
      }
    });

    return unsubscribe;
  }, [ensureUserProfile]);

  useEffect(() => {
    if (profileReady && profile?.role === 'Administrator') {
      void refreshUsers();
    }
  }, [profileReady, profile?.role, refreshUsers]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const updateOwnPreferences = useCallback(
    async (
      updates: Partial<
        Pick<UserProfile, 'displayName' | 'organization' | 'notifyCritical' | 'notifyLowStock' | 'notifyMissions'>
      >
    ) => {
      if (!user || !profile) return;
      const userRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userRef, {
          ...updates,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, profile]
  );

  const updateUserRole = useCallback(
    async (targetUid: string, newRole: UserRole) => {
      if (!user || profile?.role !== 'Administrator') {
        throw new Error('Only Administrators can update user roles.');
      }
      const userRef = doc(db, 'users', targetUid);
      try {
        await updateDoc(userRef, {
          role: newRole,
          updatedAt: serverTimestamp(),
        });
        setAllUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, role: newRole } : u)));
        if (targetUid === user.uid) {
          setProfile((prev) => (prev ? { ...prev, role: newRole } : prev));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
      }
    },
    [user, profile?.role]
  );

  const role = profile?.role;
  const isAdmin = role === 'Administrator';
  const canManageDisasters = isAdmin || role === 'Emergency Coordinator';
  const canManageInventory = isAdmin || role === 'Warehouse Manager';
  const canManageFleet = isAdmin || role === 'Fleet Manager';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        profileReady,
        allUsers,
        authError,
        signInWithGoogle,
        signOut,
        refreshUsers,
        updateOwnPreferences,
        updateUserRole,
        isAdmin,
        canManageDisasters,
        canManageInventory,
        canManageFleet,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
