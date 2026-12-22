"use client";

import { useEffect, useState } from "react";
import type { PublicUser } from "./types";
import { useT } from "@/lib/i18n";
import { track } from "@/lib/track";

export default function AuthModal({
  onClose,
  onDone,
  initialRole = "investor",
}: {
  onClose: () => void;
  onDone: (user: PublicUser) => void;
  initialRole?: "investor" | "agency";
}) {
  const { t } = useT();
  useEffect(() => track("signup_open"), []);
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
      if (!res.ok) throw new Error(data.error ?? t("somethingWrong"));
      if (mode === "signup") track("signup_done");
      onDone(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        <h2>{mode === "signup" ? t("createFree") : t("welcomeBack")}</h2>
        {mode === "signup" && (
          <div className="tabs">
            <button type="button" className={role === "investor" ? "on" : ""} onClick={() => setRole("investor")}>
              {t("imInvestor")}
            </button>
            <button type="button" className={role === "agency" ? "on" : ""} onClick={() => setRole("agency")}>
              {t("imAgency")}
            </button>
          </div>
        )}
        <p className="muted small">
          {mode === "login"
            ? t("loginToContinue")
            : role === "investor"
              ? t("investorNote")
              : t("agencyNote")}
        </p>
        {mode === "signup" && role === "agency" && <input placeholder={t("yourName")} value={f.name} onChange={set("name")} autoComplete="name" />}
        {mode === "signup" && role === "agency" && (
          <>
            <input placeholder={t("agencyName")} required value={f.agencyName} onChange={set("agencyName")} />
            <div className="row2">
              <input placeholder={t("city")} required value={f.agencyCity} onChange={set("agencyCity")} />
              <input placeholder={t("country")} required value={f.agencyCountry} onChange={set("agencyCountry")} />
            </div>
            <input placeholder={t("agencyPhone")} value={f.agencyPhone} onChange={set("agencyPhone")} />
            <input placeholder={t("website")} value={f.agencyWebsite} onChange={set("agencyWebsite")} />
          </>
        )}
        <input type="email" placeholder={t("email")} required value={f.email} onChange={set("email")} autoComplete="email" />
        <input
          type="password"
          placeholder={t("password")}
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
              {t("consentA")} <a href="/terms" target="_blank" rel="noopener">{t("terms")}</a> {t("and")}{" "}
              <a href="/privacy" target="_blank" rel="noopener">{t("privacy")}</a>.
            </span>
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? t("wait") : mode === "signup" ? t("createAccount") : t("logIn")}
        </button>
        <p className="muted small">
          {mode === "signup" ? t("haveAccount") : t("newHere")}{" "}
          <button type="button" className="linkish" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>
            {mode === "signup" ? t("logIn") : t("createAnAccount")}
          </button>
        </p>
      </form>
    </div>
  );
}
