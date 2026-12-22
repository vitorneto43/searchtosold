"use client";

import { useState } from "react";
import { dialCode, whatsappDigits } from "@/lib/contacts";
import { useT } from "@/lib/i18n";
import { track } from "@/lib/track";
import type { PropertyWithAgency } from "./types";

/** How the investor reaches whoever is selling: WhatsApp, phone, e-mail and the original listing. */
export default function ContactBox({ p, onNeedAccount }: { p: PropertyWithAgency; onNeedAccount?: () => void }) {
  return p.contactsLocked ? <LockedContact onNeedAccount={onNeedAccount} /> : <OpenContact p={p} />;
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

/** Visitors and free accounts: the seller's details are for Pro members. */
function LockedContact({ onNeedAccount }: { onNeedAccount?: () => void }) {
  const { t } = useT();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function unlock() {
    setBusy(true);
    track("unlock");
    const res = await fetch("/api/checkout", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.url) window.location.href = data.url;
    else if (res.status === 401 && onNeedAccount) onNeedAccount();
    else setMsg(res.status === 401 ? t("needAccount") : data.error ?? t("payError"));
  }
  return (
    <div className="contact-box">
      <b>🔒 {t("contactSeller")}</b>
      <span className="muted small">{t("lockedBox")}</span>
      <div className="contact-actions">
        <button className="btn primary" disabled={busy} onClick={unlock}>{busy ? t("opening") : t("unlockBtn")}</button>
      </div>
      {msg && <span className="muted small">{msg}</span>}
    </div>
  );
}
