"use client";

import { useEffect, useRef, useState } from "react";
import { dialCode, whatsappDigits } from "@/lib/contacts";
import { useT } from "@/lib/i18n";
import { track } from "@/lib/track";
import type { PropertyWithAgency, PublicUser } from "./types";

/** How the investor reaches whoever is selling: WhatsApp, phone, e-mail and the original listing. */
export interface ContactProps {
  p: PropertyWithAgency;
  user: PublicUser | null;
  /** The visitor just created the account to see this contact. */
  autoUnlock?: boolean;
  onNeedAccount?: () => void;
  onUnlocked?: (full: PropertyWithAgency) => void;
}

export default function ContactBox(props: ContactProps) {
  return props.p.contactsLocked ? <LockedContact {...props} /> : <OpenContact p={props.p} />;
}

function OpenContact({ p }: { p: PropertyWithAgency }) {
  const { t } = useT();
  const c = p.contact ?? {};
  const a = p.agency;
  const phone = c.phone || a.phone;
  const wa = whatsappDigits(c.whatsapp || a.whatsapp || "", dialCode(p.country || a.country));
  const email = c.email || a.email;
  const listing = p.url || (typeof window !== "undefined" ? `${window.location.origin}/agency/${a.id}` : "");
  const hello = t("hello", { title: p.title, link: listing });
  const nothing = !phone && !wa && !email;
  return (
    <div className="contact-box">
      <b>{t("contactSeller")}</b>
      <span className="muted small">{c.name || a.name}</span>
      <div className="contact-actions">
        {wa && (
          <a className="btn wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(hello)}`} target="_blank" rel="noopener noreferrer">
            💬 WhatsApp
          </a>
        )}
        {phone && <a className="btn" href={`tel:${phone}`}>📞 {phone}</a>}
        {email && (
          <a className="btn" href={`mailto:${email}?subject=${encodeURIComponent(t("interest", { title: p.title }))}&body=${encodeURIComponent(hello)}`}>
            ✉️ {email}
          </a>
        )}
        {p.url && (
          <a className="btn" href={p.url} target="_blank" rel="noopener noreferrer nofollow">
            🔗 {t("listingOn", { host: new URL(p.url).host.replace(/^www\./, "") })}
          </a>
        )}
        {!p.url && a.website && (
          <a className="btn" href={a.website} target="_blank" rel="noopener noreferrer nofollow">🔗 {t("agencySite")}</a>
        )}
      </div>
      {nothing && p.url && <span className="muted small">{t("detailsOnListing")}</span>}
    </div>
  );
}

/** Visitors and free accounts: one seller's contact is free, the others are for Pro members. */
function LockedContact({ p, user, autoUnlock, onNeedAccount, onUnlocked }: ContactProps) {
  const { t, lang } = useT();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [free, setFree] = useState(!user || user.freeContactLeft);
  const [asking, setAsking] = useState("");
  const [code, setCode] = useState("");
  const started = useRef(false);
  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    return { ok: !!res?.ok, d: (await res?.json().catch(() => ({}))) ?? {} };
  };

  async function openFree() {
    setBusy(true);
    setMsg("");
    track("unlock");
    const { ok, d } = await post("/api/unlock", { id: p.id, lang });
    setBusy(false);
    if (ok) return onUnlocked?.(d.property);
    if (d.code === "login") return onNeedAccount ? onNeedAccount() : setMsg(t("needAccount"));
    if (d.code === "verify") return setAsking(d.email);
    if (d.code === "used" || d.code === "limit") setFree(false);
    setMsg(d.code === "used" ? t("freeUsed") : d.code === "limit" ? t("freeLimitDay") : d.code === "wait" ? t("codeWait") : t("somethingWrong"));
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const { ok } = await post("/api/auth/verify", { code });
    setBusy(false);
    if (!ok) return setMsg(t("codeBad"));
    setAsking("");
    openFree();
  }

  async function resend() {
    const { ok } = await post("/api/auth/verify", { resend: true, lang });
    setMsg(t(ok ? "codeSent" : "codeWait"));
  }

  async function goPro() {
    setBusy(true);
    track("unlock");
    const { ok, d } = await post("/api/checkout", {});
    setBusy(false);
    if (ok && d.url) window.location.href = d.url;
    else setMsg(d.error ?? t("payError"));
  }

  // Back from the sign-up: go straight to the contact.
  useEffect(() => {
    if (!autoUnlock || !user || started.current) return;
    started.current = true;
    if (user.freeContactLeft) openFree();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUnlock, user]);

  if (asking) {
    return (
      <form className="contact-box" onSubmit={confirm}>
        <b>✉️ {t("codeTitle")}</b>
        <span className="muted small">{t("codeText", { email: asking })}</span>
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus placeholder="000000" aria-label={t("codeTitle")} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn primary" disabled={busy}>{busy ? t("wait") : t("freeBtn")}</button>
        <button type="button" className="linkish small" onClick={resend}>{t("codeAgain")}</button>
        {msg && <span className="small" role="status">{msg}</span>}
      </form>
    );
  }
  return (
    <div className="contact-box">
      <b>{free ? "🎁" : "🔒"} {t("contactSeller")}</b>
      <span className="muted small">{free ? t("freeBox") : t("lockedBox")}</span>
      <div className="contact-actions">
        <button className="btn primary" disabled={busy} onClick={free ? openFree : goPro}>{busy ? t("opening") : free ? t("freeBtn") : t("unlockBtn")}</button>
      </div>
      {msg && <span className="small" role="status">{msg}</span>}
    </div>
  );
}
