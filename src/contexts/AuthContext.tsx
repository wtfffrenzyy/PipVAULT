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
import { resolveUserPlan } from '../lib/plan';
import type { SubscriptionPlan } from '../types';

export interface ResolvedAuthSnapshot {
  user: User | null;
  isAuthenticated: boolean;
  plan: SubscriptionPlan;
  isProActive: boolean;
  isPaid: boolean;
  isLifetime: boolean;
  isElite: boolean;
  isManualOverride: boolean;
  planSource: string | null;
  planUpdatedAt: unknown;
  planVersion: number | string | null;
  entitlementReady: boolean;
}

export interface AuthContextValue extends ResolvedAuthSnapshot {
  authLoading: boolean;
  waitForAuthResolution: () => Promise<ResolvedAuthSnapshot>;
}

interface EntitlementState {
  plan: SubscriptionPlan;
  isProActive: boolean;
  isPaid: boolean;
  isLifetime: boolean;
  isElite: boolean;
  isManualOverride: boolean;
  planSource: string | null;
  planUpdatedAt: unknown;
  planVersion: number | string | null;
  entitlementReady: boolean;
}

const FAIL_CLOSED_ENTITLEMENT: EntitlementState = {
  plan: 'free',
  isProActive: false,
  isPaid: false,
  isLifetime: false,
  isElite: false,
  isManualOverride: false,
  planSource: null,
  planUpdatedAt: null,
  planVersion: null,
  entitlementReady: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveVerifiedEntitlement(): EntitlementState {
  const ready = repository.isEntitlementReady();
  const meta = repository.getMetadata();
  if (!ready) {
    return FAIL_CLOSED_ENTITLEMENT;
  }
  const resolved = resolveUserPlan(meta);
  return {
    plan: resolved.plan,
    isProActive: resolved.hasProAccess,
    isPaid: resolved.isPaid,
    isLifetime: resolved.isLifetime,
    isElite: resolved.isElite,
    isManualOverride: resolved.isManualOverride,
    planSource: resolved.planSource,
    planUpdatedAt: resolved.planUpdatedAt,
    planVersion: resolved.planVersion,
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
  const [entitlement, setEntitlement] = useState<EntitlementState>(() =>
    resolveVerifiedEntitlement()
  );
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
        setEntitlement(FAIL_CLOSED_ENTITLEMENT);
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

  // Single-document LIVE Firestore listener on users/{uid} (1 read on attach + 1 per change)
  // pointing to named database `ai-studio-pipvault-89f9f23b-2f3c-45ee-8d19-79cb933ecdd3`.
  // Replaces entitlement state cleanly on EVERY update — both upgrades AND downgrades.
  useEffect(() => {
    const uid = user?.uid || '';
    if (!isFirebaseConfigured || !uid) {
      return;
    }

    let active = true;
    const unsubscribe = subscribeToUserProfile(uid, ({ profile, offline }) => {
      if (!active) return;
      clearStaleEntitlementStorageKeys();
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
  const {
    plan,
    isProActive,
    isPaid,
    isLifetime,
    isElite,
    isManualOverride,
    planSource,
    planUpdatedAt,
    planVersion,
    entitlementReady,
  } = entitlement;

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
      isPaid: next.isPaid,
      isLifetime: next.isLifetime,
      isElite: next.isElite,
      isManualOverride: next.isManualOverride,
      planSource: next.planSource,
      planUpdatedAt: next.planUpdatedAt,
      planVersion: next.planVersion,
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
      isPaid,
      isLifetime,
      isElite,
      isManualOverride,
      planSource,
      planUpdatedAt,
      planVersion,
      entitlementReady,
      waitForAuthResolution,
    }),
    [
      user,
      authLoading,
      isAuthenticated,
      plan,
      isProActive,
      isPaid,
      isLifetime,
      isElite,
      isManualOverride,
      planSource,
      planUpdatedAt,
      planVersion,
      entitlementReady,
      waitForAuthResolution,
    ]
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
