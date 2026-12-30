"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signIn, signUp, getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { asset } from "@/lib/paths";
import { useAuth } from "@/components/auth-context";

type Mode = "signin" | "signup" | "forgot";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Deep link support: /login?forgot=1 opens the reset form directly
  // (used by the admin screen's "Forgot password?" entry and by the app-wide
  // fallback for dead/expired reset links). reset_failed=1 explains why.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("forgot")) setMode("forgot");
    if (params.has("reset_failed")) {
      setNotice(
        "That reset link has expired or can't be used here. Enter your email below and we'll send you a fresh one."
      );
    }
  }, []);

  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75M6.75 21.75h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75A2.25 2.25 0 0 0 4.5 12.75v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
          </svg>
        </span>
        <h1 className="text-2xl font-bold">Accounts need Supabase</h1>
        <p className="text-sm leading-relaxed text-muted">
          The login backend isn&apos;t connected yet. Add{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
          to your environment, then run <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">supabase/schema.sql</code>.
        </p>
        <Link href="/products" className="btn-ghost mt-2 rounded-full px-7 py-3 text-sm font-semibold">
          Keep shopping
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
      </div>
    );
  }

  if (user) {
    router.replace("/account");
    return null;
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const supabase = getSupabase();
        if (!supabase) throw new Error("Supabase is not configured");
        // The email link must land on this exact site, so point it at the
        // URL the visitor is actually on (works on Cloudflare, GitHub Pages
        // and localhost). The domain must be allow-listed under Supabase →
        // Authentication → URL Configuration → Redirect URLs.
        const redirectTo = `${window.location.origin}${asset("/reset-password/")}`;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo }
        );
        if (resetError) throw new Error(resetError.message);
        setNotice(
          `Password reset email sent to ${email.trim()}. Open it on this device and you'll be able to set a new password.`
        );
      } else if (mode === "signin") {
        await signIn(email.trim(), password);
        router.push("/account");
      } else {
        const res = await signUp(email.trim(), password);
        if (res.needsConfirmation) {
          setNotice("Account created! Check your inbox to confirm your email, then sign in.");
        } else {
          router.push("/account");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-line bg-card p-8">
        <div className="flex rounded-full border border-line bg-white/[0.03] p-1 text-sm font-medium">
          {(["signin", "signup"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 rounded-full px-4 py-2 transition ${
                mode === m ? "bg-accent text-white" : "text-muted hover:text-white"
              }`}
            >
              {m === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        <h1 className="mt-6 text-xl font-bold">
          {mode === "signin" ? "Welcome back" : mode === "signup" ? "Join Sudatell" : "Reset your password"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {mode === "signin"
            ? "Sign in to track and manage your orders."
            : mode === "signup"
              ? "Create an account to track orders and check out faster."
              : "Enter your account email and we'll send you a reset link."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          {mode !== "forgot" && (
            <label className="block">
              <span className="text-xs font-medium text-muted">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
              />
            </label>
          )}

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl border border-mint/30 bg-mint/10 px-4 py-2.5 text-xs text-mint">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full rounded-full py-3 text-sm font-semibold disabled:opacity-60"
          >
            {busy
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "forgot" ? "signin" : "forgot");
              setError(null);
              setNotice(null);
            }}
            className="font-medium text-accent hover:underline"
          >
            {mode === "forgot" ? "← Back to sign in" : "Forgot password?"}
          </button>
          {mode === "signin" && (
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setNotice(null);
              }}
              className="text-muted hover:text-soft"
            >
              Create account
            </button>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-muted">
          Guest checkout still works — an account only adds order tracking.
        </p>
      </div>
    </div>
  );
}
