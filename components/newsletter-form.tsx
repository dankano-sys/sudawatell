"use client";

import { useState } from "react";
import { saveSubscriber } from "@/lib/supabase";

/**
 * Newsletter signup in the footer. Saves the email to the Supabase
 * `subscribers` table when configured; otherwise behaves as a demo form.
 * Visual design identical to the previous static markup.
 */
export default function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || status === "busy") return;
    setStatus("busy");
    try {
      await saveSubscriber(email.trim().toLowerCase());
      setStatus("done");
      setEmail("");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div>
      <form onSubmit={submit} className="mt-4 flex overflow-hidden rounded-full border border-line bg-white/[0.03] focus-within:border-accent/60">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status !== "idle") setStatus("idle");
          }}
          placeholder="you@email.com"
          className="w-full bg-transparent px-4 py-2.5 text-sm placeholder:text-muted focus:outline-none"
        />
        <button
          type="submit"
          disabled={status === "busy"}
          className="btn-primary shrink-0 px-4 text-sm font-semibold disabled:opacity-60"
        >
          {status === "busy" ? "…" : "Join"}
        </button>
      </form>
      <p className="mt-3 text-xs text-muted/70">
        {status === "done"
          ? "You're on the list — welcome aboard!"
          : status === "error"
            ? "Something went wrong. Please try again."
            : "Unsubscribe anytime. We never share your data."}
      </p>
    </div>
  );
}
