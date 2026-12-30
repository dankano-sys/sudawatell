"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/components/auth-context";
import { LoadingBlock } from "@/components/order-ui";

/**
 * Lands here from the password-reset email link (Supabase PKCE ?code= or
 * implicit #access_token — supabase-js picks the session up automatically).
 * The visitor then sets a new password for their account.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    // Give the PKCE ?code= exchange a moment, then decide.
    const timer = setTimeout(() => setChecking(false), 1200);
    return () => clearTimeout(timer);
  }, [authLoading]);

  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Reset password</h1>
        <p className="text-sm text-muted">The backend isn&apos;t connected yet.</p>
        <Link href="/login" className="btn-ghost mt-2 rounded-full px-7 py-3 text-sm font-semibold">
          Back to sign in
        </Link>
      </div>
    );
  }

  if (authLoading || (checking && !done)) {
    return (
      <div className="py-32">
        <LoadingBlock />
        <p className="mt-6 text-center text-sm text-muted">Verifying your reset link…</p>
      </div>
    );
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabase()!;
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw new Error(updateError.message);
      // Sign out so the user signs in fresh with the new password.
      await supabase.auth.signOut();
      setDone(true);
      setTimeout(() => router.push("/login"), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update the password.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full border border-mint/40 bg-mint/10 text-mint">
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </span>
        <h1 className="text-2xl font-bold">Password updated</h1>
        <p className="text-sm text-muted">Redirecting you to the sign-in page…</p>
        <Link href="/login" className="btn-primary mt-2 rounded-full px-8 py-3 text-sm font-semibold">
          Sign in now
        </Link>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Reset link not valid</h1>
        <p className="text-sm leading-relaxed text-muted">
          This page only works right after clicking the link in a password-reset email, on the same
          device and browser. Links also expire after a while.
        </p>
        <Link href="/login" className="btn-primary mt-2 rounded-full px-8 py-3 text-sm font-semibold">
          Request a new reset email
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-line bg-card p-8">
        <h1 className="text-xl font-bold">Set a new password</h1>
        <p className="mt-1 text-sm text-muted">
          You&apos;re signed in as <span className="text-soft">{user.email}</span>. Choose a new
          password for your account.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted">New password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Confirm new password</span>
            <input
              type="password"
              required
              minLength={6}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Type it again"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full rounded-full py-3 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Updating…" : "Update password"}
          </button>
        </form>
      </div>
    </div>
  );
}
