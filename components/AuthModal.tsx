"use client";

import { useState } from "react";
import type { PublicUser } from "./types";

export default function AuthModal({
  onClose,
  onDone,
  initialRole = "investor",
}: {
  onClose: () => void;
  onDone: (user: PublicUser) => void;
  initialRole?: "investor" | "agency";
}) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [role, setRole] = useState<"investor" | "agency">(initialRole);
  const [f, setF] = useState({ name: "", email: "", password: "", agencyName: "", agencyCity: "", agencyCountry: "", agencyWebsite: "", agencyPhone: "" });
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, role, acceptTerms: accepted }),
      });
      const data = await res.json().catch(() => ({ error: `The server had a problem (error ${res.status}). Please try again in a moment.` }));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      onDone(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        <h2>{mode === "signup" ? "Create your free account" : "Welcome back"}</h2>
        {mode === "signup" && (
          <div className="tabs">
            <button type="button" className={role === "investor" ? "on" : ""} onClick={() => setRole("investor")}>
              I&apos;m an investor
            </button>
            <button type="button" className={role === "agency" ? "on" : ""} onClick={() => setRole("agency")}>
              I&apos;m a real-estate agency
            </button>
          </div>
        )}
        <p className="muted small">
          {mode === "login"
            ? "Log in to continue."
            : role === "investor"
              ? "Your first 3 searches are free. No card needed."
              : "List your properties for free and reach investors worldwide."}
        </p>
        {mode === "signup" && <input placeholder="Your name" value={f.name} onChange={set("name")} autoComplete="name" />}
        {mode === "signup" && role === "agency" && (
          <>
            <input placeholder="Agency name*" required value={f.agencyName} onChange={set("agencyName")} />
            <div className="row2">
              <input placeholder="City*" required value={f.agencyCity} onChange={set("agencyCity")} />
              <input placeholder="Country*" required value={f.agencyCountry} onChange={set("agencyCountry")} />
            </div>
            <input placeholder="WhatsApp / phone for investors (with country code)" value={f.agencyPhone} onChange={set("agencyPhone")} />
            <input placeholder="Website (https://...)" value={f.agencyWebsite} onChange={set("agencyWebsite")} />
          </>
        )}
        <input type="email" placeholder="E-mail" required value={f.email} onChange={set("email")} autoComplete="email" />
        <input
          type="password"
          placeholder="Password (8+ characters)"
          required
          minLength={8}
          value={f.password}
          onChange={set("password")}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />
        {mode === "signup" && (
          <label className="consent">
            <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>
              I am 18 or older and I agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Use</a> and the{" "}
              <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.
            </span>
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
        </button>
        <p className="muted small">
          {mode === "signup" ? "Already have an account? " : "New to Search to Sold? "}
          <button type="button" className="linkish" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>
            {mode === "signup" ? "Log in" : "Create an account"}
          </button>
        </p>
      </form>
    </div>
  );
}
