"use client";

import { useState } from "react";

const TOPICS = [
  "Question about a property or agency",
  "My account or login",
  "Pro plan, payment or refund",
  "Privacy / my personal data (LGPD, GDPR)",
  "Remove a listing or my agency's details",
  "Report a problem or abuse",
  "Other",
];

export default function SupportForm() {
  const [f, setF] = useState({ name: "", email: "", topic: TOPICS[0], message: "", website: "" });
  const [state, setState] = useState<{ busy?: boolean; error?: string; ticket?: string }>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ busy: true });
    try {
      const res = await fetch("/api/support", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send your message. Please try again.");
      setState({ ticket: data.ticket });
      setF({ ...f, message: "" });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Could not send your message." });
    }
  }

  if (state.ticket) {
    return (
      <div className="panel">
        <p className="ok"><strong>✓ Message received.</strong></p>
        <p>Your ticket number is <strong>{state.ticket}</strong>. We reply by e-mail, usually within 2 business days (privacy requests within 15 days at most).</p>
      </div>
    );
  }

  return (
    <form className="panel" onSubmit={submit}>
      <input placeholder="Your name" value={f.name} onChange={set("name")} maxLength={80} />
      <input type="email" required placeholder="Your e-mail (we reply here)" value={f.email} onChange={set("email")} maxLength={120} />
      <select value={f.topic} onChange={set("topic")}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
      <textarea required rows={6} placeholder="How can we help? (English, Portuguese or Spanish)" value={f.message} onChange={set("message")} maxLength={4000} />
      {/* Hidden field: bots fill it, people don't. */}
      <input className="hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
      <p className="muted small">We use your e-mail only to answer this message. See our <a href="/privacy">Privacy Policy</a>.</p>
      {state.error && <p className="error">{state.error}</p>}
      <button className="btn primary" disabled={state.busy}>{state.busy ? "Sending…" : "Send message"}</button>
    </form>
  );
}
