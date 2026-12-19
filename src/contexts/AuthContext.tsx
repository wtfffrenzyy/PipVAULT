import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  auth,
  isFirebaseConfigured,
  onAuthStateChanged,
  subscribeToUserProfile,
  waitForFirebaseAuthReady,
  type User,
} from '../services/firebase';
import { repository } from '../services/repository';
import { clearStaleEntitlementStorageKeys } from '../config/planLimits';
import { isPaidPlanTier, resolveActivePlan } from '../lib/plan';
import type { SubscriptionPlan } from '../types';

export interface ResolvedAuthSnapshot {
  user: User | null;
  isAuthenticated: boolean;
  plan: SubscriptionPlan;
  isProActive: boolean;
  entitlementReady: boolean;
}

export interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  plan: SubscriptionPlan;
  isProActive: boolean;
  entitlementReady: boolean;
  waitForAuthResolution: () => Promise<ResolvedAuthSnapshot>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveVerifiedEntitlement(): {
  plan: SubscriptionPlan;
  isProActive: boolean;
  entitlementReady: boolean;
} {
  const ready = repository.isEntitlementReady();
  const meta = repository.getMetadata();
  if (!ready) {
    return { plan: 'free', isProActive: false, entitlementReady: false };
  }
  const plan = resolveActivePlan(meta);
  return {
    plan,
    isProActive: isPaidPlanTier(plan),
    entitlementReady: true,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() =>
    isFirebaseConfigured ? auth?.currentUser ?? null : null
  );
  const [authLoading, setAuthLoading] = useState<boolean>(() =>
    Boolean(isFirebaseConfigured && auth && !auth.currentUser)
  );
  const [entitlement, setEntitlement] = useState(() => resolveVerifiedEntitlement());
  const [repoLoggedIn, setRepoLoggedIn] = useState<boolean>(() => {
    const meta = repository.getMetadata();
    return Boolean(meta.isLoggedIn && !meta.isGuest);
  });

  const userRef = useRef<User | null>(user);
  userRef.current = user;
  const authLoadingRef = useRef<boolean>(authLoading);
  authLoadingRef.current = authLoading;

  useEffect(() => {
    clearStaleEntitlementStorageKeys();

    const syncRepoState = () => {
      const meta = repository.getMetadata();
      setEntitlement(resolveVerifiedEntitlement());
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

        if (!firebaseUser) {
          syncRepoState();
        }
      },
      () => {
        if (!isMounted) return;
        authLoadingRef.current = false;
        setAuthLoading(false);
        setEntitlement({ plan: 'free', isProActive: false, entitlementReady: false });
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

  // Single-document LIVE Firestore listener on users/{uid} (1 read on attach + 1 per change).
  // Automatically reflects admin plan changes (free / pro / lifetime / elite) without logout or reload.
  useEffect(() => {
    const uid = user?.uid || '';
    if (!isFirebaseConfigured || !uid) {
      return;
    }

    let active = true;
    const unsubscribe = subscribeToUserProfile(uid, ({ profile, offline }) => {
      if (!active) return;
      repository.applyLiveUserProfile(uid, profile, offline);
      setEntitlement(resolveVerifiedEntitlement());
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.uid]);

  const isAuthenticated = isFirebaseConfigured
    ? Boolean(user) || (authLoading && repoLoggedIn)
    : repoLoggedIn;
  const { plan, isProActive, entitlementReady } = entitlement;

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

    const next = resolveVerifiedEntitlement();
    const meta = repository.getMetadata();
    const nextAuth = isFirebaseConfigured
      ? Boolean(readyUser)
      : Boolean(meta.isLoggedIn && !meta.isGuest);

    return {
      user: readyUser,
      isAuthenticated: nextAuth,
      plan: next.plan,
      isProActive: next.isProActive,
      entitlementReady: next.entitlementReady,
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authLoading,
      isAuthenticated,
      plan,
      isProActive,
      entitlementReady,
      waitForAuthResolution,
    }),
    [user, authLoading, isAuthenticated, plan, isProActive, entitlementReady, waitForAuthResolution]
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
