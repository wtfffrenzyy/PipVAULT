import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  auth,
  isFirebaseConfigured,
  onAuthStateChanged,
  waitForFirebaseAuthReady,
  type User,
} from '../services/firebase';
import { repository } from '../services/repository';
import type { SubscriptionPlan } from '../types';

export interface ResolvedAuthSnapshot {
  user: User | null;
  isAuthenticated: boolean;
  plan: SubscriptionPlan;
  isProActive: boolean;
}

export interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  plan: SubscriptionPlan;
  isProActive: boolean;
  waitForAuthResolution: () => Promise<ResolvedAuthSnapshot>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolvePlanFromMetadata(): SubscriptionPlan {
  const raw = repository.getMetadata().plan;
  if (raw === 'pro' || raw === 'elite') return raw;
  return 'free';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() =>
    isFirebaseConfigured ? auth?.currentUser ?? null : null
  );
  const [authLoading, setAuthLoading] = useState<boolean>(() =>
    Boolean(isFirebaseConfigured && auth && !auth.currentUser)
  );
  const [plan, setPlan] = useState<SubscriptionPlan>(() => resolvePlanFromMetadata());
  const [repoLoggedIn, setRepoLoggedIn] = useState<boolean>(() => {
    const meta = repository.getMetadata();
    return Boolean(meta.isLoggedIn && !meta.isGuest);
  });

  const userRef = useRef<User | null>(user);
  userRef.current = user;
  const authLoadingRef = useRef<boolean>(authLoading);
  authLoadingRef.current = authLoading;

  useEffect(() => {
    const syncRepoState = () => {
      const meta = repository.getMetadata();
      setPlan(resolvePlanFromMetadata());
      setRepoLoggedIn(Boolean(meta.isLoggedIn && !meta.isGuest));
    };

    syncRepoState();
    const unsubRepo = repository.subscribe(syncRepoState);

    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return () => {
        unsubRepo();
      };
    }

    let isMounted = true;
    const unsubAuth = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        if (!isMounted) return;
        userRef.current = firebaseUser;
        authLoadingRef.current = false;
        setUser(firebaseUser);
        setAuthLoading(false);

        if (firebaseUser) {
          void repository.refreshUserProfile().then(() => {
            if (isMounted) {
              setPlan(resolvePlanFromMetadata());
            }
          });
        } else {
          syncRepoState();
        }
      },
      () => {
        if (!isMounted) return;
        authLoadingRef.current = false;
        setAuthLoading(false);
      }
    );

    void waitForFirebaseAuthReady().then((readyUser) => {
      if (!isMounted) return;
      if (authLoadingRef.current) {
        userRef.current = readyUser;
        authLoadingRef.current = false;
        setUser(readyUser);
        setAuthLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubRepo();
      unsubAuth();
    };
  }, []);

  const isAuthenticated = isFirebaseConfigured
    ? Boolean(user) || (authLoading && repoLoggedIn)
    : repoLoggedIn;
  const isProActive = plan === 'pro' || plan === 'elite';

  const waitForAuthResolution = useCallback(async (): Promise<ResolvedAuthSnapshot> => {
    const readyUser = isFirebaseConfigured
      ? auth?.currentUser || (await waitForFirebaseAuthReady())
      : null;

    if (readyUser) {
      userRef.current = readyUser;
      setUser(readyUser);
    }
    authLoadingRef.current = false;
    setAuthLoading(false);

    if (readyUser) {
      await repository.refreshUserProfile().catch(() => null);
    }

    const nextPlan = resolvePlanFromMetadata();
    const meta = repository.getMetadata();
    const nextAuth = isFirebaseConfigured
      ? Boolean(readyUser)
      : Boolean(meta.isLoggedIn && !meta.isGuest);

    return {
      user: readyUser,
      isAuthenticated: nextAuth,
      plan: nextPlan,
      isProActive: nextPlan === 'pro' || nextPlan === 'elite',
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authLoading,
      isAuthenticated,
      plan,
      isProActive,
      waitForAuthResolution,
    }),
    [user, authLoading, isAuthenticated, plan, isProActive, waitForAuthResolution]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
