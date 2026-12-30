"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  adminListUsers,
  adminUpdateUser,
  type AdminUserRow,
} from "@/lib/supabase";
import { useAuth } from "@/components/auth-context";
import { LoadingBlock } from "@/components/order-ui";

/**
 * Admin → Users tab.
 * Lists every registered account and lets the admin edit details,
 * reset passwords and grant/revoke admin access (admin-setup.sql RPCs).
 */
export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rows = await adminListUsers();
      setUsers(rows);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} — make sure supabase/admin-setup.sql has been run.`
          : "Failed to load users."
      );
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!users) return null;
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.full_name ?? "").toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q)
    );
  }, [users, query]);

  async function removeAdminFlag(u: AdminUserRow) {
    if (!confirm(`Remove admin access from ${u.email}?`)) return;
    setBusy(true);
    setError(null);
    try {
      await adminUpdateUser({ userId: u.id, isAdmin: false });
      await load();
      setNotice(`${u.email} is no longer an admin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setBusy(false);
    }
  }

  if (users === null) {
    return (
      <div className="mt-5">
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Every registered account. You can fix a customer&apos;s details, change their email, set a
          new password for them, or promote them to admin.
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email or phone…"
          className="w-full max-w-xs rounded-full border border-line bg-white/[0.04] px-4 py-2.5 text-sm placeholder:text-muted focus:border-accent/60 focus:outline-none"
        />
      </div>

      {error && (
        <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="mt-4 rounded-xl border border-mint/30 bg-mint/10 px-4 py-3 text-sm text-mint">
          {notice}
        </p>
      )}

      {filtered!.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-line bg-card px-6 py-14 text-center text-sm text-muted">
          No registered users{query ? " match that search" : " yet"}.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-5 py-3 font-medium">Phone</th>
                <th className="px-5 py-3 font-medium">Joined</th>
                <th className="px-5 py-3 font-medium">Last sign-in</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered!.map((u) => {
                const isMe = me?.id === u.id;
                return (
                  <tr key={u.id} className="border-b border-line/60 last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium text-soft">
                        {u.full_name || "—"}
                        {isMe && <span className="ml-2 text-xs text-accent">(you)</span>}
                      </p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </td>
                    <td className="px-5 py-3 text-muted">{u.phone || "—"}</td>
                    <td className="px-5 py-3 text-muted">
                      {new Date(u.created_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-5 py-3 text-muted">
                      {u.last_sign_in_at
                        ? new Date(u.last_sign_in_at).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })
                        : "Never"}
                    </td>
                    <td className="px-5 py-3">
                      {u.is_admin ? (
                        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">
                          Admin
                        </span>
                      ) : (
                        <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                          Customer
                        </span>
                      )}
                      {!u.email_confirmed && (
                        <span className="ml-2 rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] text-amber-300">
                          unconfirmed
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => {
                            setEditing(u);
                            setError(null);
                            setNotice(null);
                          }}
                          className="rounded-full border border-line px-4 py-1.5 text-xs font-semibold transition hover:border-accent/60 hover:text-accent"
                        >
                          Edit
                        </button>
                        {u.is_admin && !isMe && (
                          <button
                            onClick={() => void removeAdminFlag(u)}
                            disabled={busy}
                            className="rounded-full border border-red-500/40 px-4 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                          >
                            Revoke admin
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <EditUserModal
          user={editing}
          isMe={me?.id === editing.id}
          onClose={() => setEditing(null)}
          onSaved={async (msg) => {
            setEditing(null);
            setNotice(msg);
            await load();
          }}
        />
      )}
    </div>
  );
}

function EditUserModal({
  user,
  isMe,
  onClose,
  onSaved,
}: {
  user: AdminUserRow;
  isMe: boolean;
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
}) {
  const [fullName, setFullName] = useState(user.full_name ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [password, setPassword] = useState("");
  const [makeAdmin, setMakeAdmin] = useState(user.is_admin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminUpdateUser({
        userId: user.id,
        fullName,
        phone,
        email,
        password: password || undefined,
        isAdmin: makeAdmin,
      });
      const bits = [`${user.email} updated`];
      if (password) bits.push("new password set");
      if (makeAdmin !== user.is_admin) bits.push(makeAdmin ? "promoted to admin" : "admin revoked");
      await onSaved(bits.join(" · ") + ".");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Edit user</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-white/5"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={save} className="mt-5 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted">Full name</span>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Customer name"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Phone</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 …"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Email (they will sign in with this)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@email.com"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">New password (leave blank to keep)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              placeholder="At least 6 characters"
              className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-sm">
            <input
              type="checkbox"
              checked={makeAdmin}
              onChange={(e) => setMakeAdmin(e.target.checked)}
              disabled={isMe}
              className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
            />
            <span className={isMe ? "text-muted" : "text-soft"}>
              Admin access
              {isMe && " — you can't revoke your own admin access here"}
            </span>
          </label>

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}
          <p className="text-xs text-muted">
            Changing a password or email signs the customer out of their other sessions the next
            time their token refreshes — tell them to sign in again.
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary rounded-full px-8 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
