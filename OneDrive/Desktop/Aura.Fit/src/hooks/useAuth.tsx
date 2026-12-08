import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  fetchUserProfile,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  updateUserProfile,
  type AuthResult,
} from '@/services/authService';
import type { UserProfile } from '@/types/workout';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isSupabaseReady: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (username: string, email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  saveProfile: (input: {
    username: string;
    heightCm: number | null;
    weightKg: number | null;
  }) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isSupabaseReady = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseReady);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileForUser = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      return;
    }
    try {
      const fallback =
        (currentUser.user_metadata?.username as string | undefined) ??
        currentUser.email?.split('@')[0] ??
        'Athlete';
      const fetched = await fetchUserProfile(currentUser.id, fallback);
      setProfile(fetched);
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load profile');
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setAuthError('Session expired or invalid. Please sign in again.');
          setSession(null);
          setUser(null);
          setProfile(null);
        } else {
          setSession(data.session);
          setUser(data.session?.user ?? null);
          await loadProfileForUser(data.session?.user ?? null);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadProfileForUser(nextSession?.user ?? null);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    return signInWithEmail(email, password);
  }, []);

  const signUp = useCallback(async (username: string, email: string, password: string) => {
    return signUpWithEmail(username, email, password);
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfileForUser(user);
  }, [loadProfileForUser, user]);

  const saveProfile = useCallback(
    async (input: { username: string; heightCm: number | null; weightKg: number | null }) => {
      if (!user) return { error: 'You must be signed in to update your profile.' };
      const res = await updateUserProfile(user.id, input);
      if (res.profile) {
        setProfile(res.profile);
      }
      return { error: res.error };
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isSupabaseReady,
        authError,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        saveProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
