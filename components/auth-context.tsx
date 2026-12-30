"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  getSupabase,
  isSupabaseConfigured,
  isAdminUser,
  type AuthUser,
} from "@/lib/supabase";
import { asset } from "@/lib/paths";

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
    let gotSession = false;

    async function sync(user: AuthUser | null) {
      if (cancelled) return;
      const isAdmin = user ? await isAdminUser(user.id) : false;
      if (cancelled) return;
      setState({ user, isAdmin, loading: false });
    }

    // Email links (password reset, signup confirmation) carry ?code= and can
    // land on ANY page: when the link's redirect target is not allow-listed,
    // Supabase falls back to the project Site URL (e.g. localhost:3000/?code=
    // instead of /reset-password/?code=). Handle success and failure here,
    // app-wide, so no dead ?code= ever strands the visitor.
    const params = new URLSearchParams(window.location.search);
    const hasAuthParams = params.has("code") || params.has("error");

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) gotSession = true;
      if (event === "PASSWORD_RECOVERY" && session) {
        // The reset code was exchanged successfully on whatever page it
        // landed on — send the visitor to the new-password form.
        const url = new URL(window.location.href);
        url.searchParams.delete("code");
        window.history.replaceState({}, "", url);
        window.location.assign(asset("/reset-password/"));
        return;
      }
      sync(session?.user ?? null);
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) gotSession = true;
      sync(data.session?.user ?? null);
    });

    // Watchdog: if the ?code= could not be exchanged (expired, already used,
    // or the link was opened on a different site than where the email was
    // requested, so the PKCE verifier is missing), drop the dead params and
    // route to the forgot-password form to request a fresh link.
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    if (hasAuthParams) {
      watchdog = setTimeout(() => {
        if (cancelled || gotSession) return;
        window.location.replace(asset("/login/?forgot=1&reset_failed=1"));
      }, 6000);
    }

    return () => {
      cancelled = true;
      if (watchdog) clearTimeout(watchdog);
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthCtx.Provider value={state}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthCtx);
}
