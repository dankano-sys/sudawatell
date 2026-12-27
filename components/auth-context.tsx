"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  getSupabase,
  isSupabaseConfigured,
  isAdminUser,
  type AuthUser,
} from "@/lib/supabase";

type AuthState = {
  user: AuthUser | null;
  isAdmin: boolean;
  loading: boolean;
};

const AuthCtx = createContext<AuthState>({
  user: null,
  isAdmin: false,
  loading: false,
});

/** App-wide auth state (null user when Supabase is not configured). */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAdmin: false,
    loading: isSupabaseConfigured,
  });

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    let cancelled = false;

    async function sync(user: AuthUser | null) {
      if (cancelled) return;
      const isAdmin = user ? await isAdminUser(user.id) : false;
      if (cancelled) return;
      setState({ user, isAdmin, loading: false });
    }

    supabase.auth.getSession().then(({ data }) => sync(data.session?.user ?? null));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      sync(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthCtx.Provider value={state}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthCtx);
}
