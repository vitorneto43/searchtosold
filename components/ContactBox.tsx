"use client";

import { useState } from "react";
import { dialCode, whatsappDigits } from "@/lib/contacts";
import type { PropertyWithAgency } from "./types";

/** How the investor reaches whoever is selling: WhatsApp, phone, e-mail and the original listing. */
export default function ContactBox({ p }: { p: PropertyWithAgency }) {
  if (p.contactsLocked) return <LockedContact />;
  const c = p.contact ?? {};
  const a = p.agency;
  const phone = c.phone || a.phone;
  const wa = whatsappDigits(c.whatsapp || a.whatsapp || "", dialCode(p.country || a.country));
  const email = c.email || a.email;
  const listing = p.url || (typeof window !== "undefined" ? `${window.location.origin}/agency/${a.id}` : "");
  const hello = `Hello! I saw this property on Search to Sold and I'm interested: ${p.title} (${listing})`;
  const nothing = !phone && !wa && !email;
  return (
    <div className="contact-box">
      <b>Contact the seller</b>
      <span className="muted small">{c.name || a.name}</span>
      <div className="contact-actions">
        {wa && (
          <a className="btn wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(hello)}`} target="_blank" rel="noopener noreferrer">
            💬 WhatsApp
          </a>
        )}
        {phone && <a className="btn" href={`tel:${phone}`}>📞 {phone}</a>}
        {email && (
          <a className="btn" href={`mailto:${email}?subject=${encodeURIComponent(`Interest: ${p.title}`)}&body=${encodeURIComponent(hello)}`}>
            ✉️ {email}
          </a>
        )}
        {p.url && (
          <a className="btn" href={p.url} target="_blank" rel="noopener noreferrer nofollow">
            🔗 Listing on {new URL(p.url).host.replace(/^www\./, "")}
          </a>
        )}
        {!p.url && a.website && (
          <a className="btn" href={a.website} target="_blank" rel="noopener noreferrer nofollow">🔗 Agency website</a>
        )}
      </div>
      {nothing && p.url && <span className="muted small">The contact details are on the listing page.</span>}
    </div>
  );
}

/** Visitors and free accounts: the seller's details are for Pro members. */
function LockedContact() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function unlock() {
    setBusy(true);
    const res = await fetch("/api/checkout", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.url) window.location.href = data.url;
    else setMsg(res.status === 401 ? "Create a free account first (Log in at the top), then unlock Pro." : data.error ?? "Could not open the payment page.");
  }
  return (
    <div className="contact-box">
      <b>🔒 Contact the seller</b>
      <span className="muted small">WhatsApp, phone, e-mail, full address and the original listing are for Pro members.</span>
      <div className="contact-actions">
        <button className="btn primary" disabled={busy} onClick={unlock}>{busy ? "Opening…" : "Unlock with Pro, $5/month"}</button>
      </div>
      {msg && <span className="muted small">{msg}</span>}
    </div>
  );
}
