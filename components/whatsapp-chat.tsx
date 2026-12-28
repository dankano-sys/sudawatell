"use client";

import { useState } from "react";

/**
 * Floating WhatsApp chat widget for the storefront.
 *
 * The store's WhatsApp number comes from NEXT_PUBLIC_WHATSAPP_NUMBER
 * (international format, digits only, e.g. 2348012345678). When it is not
 * configured the widget falls back to a default number so it always works
 * — set the env var to point it at the real store number.
 */
const NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "2348012345678").replace(/\D/g, "");

const QUICK_QUESTIONS = [
  "Is this phone in stock?",
  "How long does delivery take?",
  "I have a trade-in question",
];

export default function WhatsAppChat() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("Hi Sudatell! I have a question about a phone.");

  if (!NUMBER) return null;

  const chatUrl = `https://wa.me/${NUMBER}?text=${encodeURIComponent(message.trim() || "Hi Sudatell!")}`;

  return (
    <div className="fixed bottom-5 right-5 z-[60] sm:bottom-6 sm:right-6">
      {open && (
        <div
          className="mb-3 w-[min(21rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-line bg-card shadow-2xl shadow-black/50"
          role="dialog"
          aria-label="Chat with Sudatell on WhatsApp"
        >
          {/* header */}
          <div className="flex items-center gap-3 bg-gradient-to-r from-[#128c7e] to-[#25d366] px-4 py-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
              <WhatsAppIcon className="h-5 w-5 text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">Chat with Sudatell</p>
              <p className="text-xs text-white/80">Typically replies within minutes</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-white/15"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* body */}
          <div className="p-4">
            <p className="text-xs text-muted">We usually reply within a few minutes during business hours.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => setMessage(q)}
                  className="rounded-full border border-line bg-white/[0.04] px-3 py-1.5 text-xs text-soft transition hover:border-[#25d366]/60 hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={500}
              aria-label="Your message"
              className="mt-3 w-full resize-none rounded-xl border border-line bg-white/[0.04] px-3 py-2.5 text-sm placeholder:text-muted focus:border-[#25d366]/60 focus:outline-none"
              placeholder="Type your message…"
            />
            <a
              href={chatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#25d366] px-5 py-2.5 text-sm font-bold text-[#04231b] transition hover:bg-[#2fe072]"
            >
              <WhatsAppIcon className="h-4 w-4" />
              Start chat on WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* floating button */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close WhatsApp chat" : "Chat with us on WhatsApp"}
        aria-expanded={open}
        className="ml-auto grid h-14 w-14 place-items-center rounded-full bg-[#25d366] shadow-lg shadow-[#25d366]/30 transition hover:scale-105 hover:bg-[#2fe072] active:scale-95"
      >
        {open ? (
          <svg className="h-6 w-6 text-[#04231b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        ) : (
          <WhatsAppIcon className="h-7 w-7 text-[#04231b]" />
        )}
      </button>
    </div>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.62 2 2.23 6.39 2.23 11.81c0 1.84.5 3.57 1.4 5.06L2 22l5.28-1.38a9.9 9.9 0 0 0 4.76 1.21h.01c5.42 0 9.81-4.39 9.81-9.81S17.46 2 12.04 2Zm0 17.93h-.01a8.2 8.2 0 0 1-4.13-1.13l-.3-.18-3.06.8.82-2.98-.19-.31a8.13 8.13 0 0 1-1.24-4.32c0-4.5 3.66-8.16 8.16-8.16 2.18 0 4.23.85 5.77 2.39a8.1 8.1 0 0 1 2.39 5.77c0 4.5-3.66 8.12-8.21 8.12Zm4.5-6.08c-.25-.12-1.46-.72-1.68-.8-.23-.08-.39-.13-.56.13-.17.25-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.13-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.71-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z" />
    </svg>
  );
}
