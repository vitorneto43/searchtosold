"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatPrice, photo } from "@/lib/property-constants";
import { useT, type Key } from "@/lib/i18n";
import { track } from "@/lib/track";
import type { PropertyWithAgency, PublicUser } from "./types";
import ContactBox from "./ContactBox";

export default function PropertyModal({ p: given, user, onClose, onNeedAccount, autoUnlock, onUnlocked }: {
  p: PropertyWithAgency;
  user: PublicUser | null;
  onClose: () => void;
  onNeedAccount?: () => void;
  autoUnlock?: boolean;
  onUnlocked?: () => void;
}) {
  const [full, setFull] = useState<PropertyWithAgency | null>(null);
  const p = full ?? given;
  const [i, setI] = useState(0);
  const { t } = useT();
  useEffect(() => track("property"), []);
  const n = p.images.length;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        {n > 0 && (
          <div className="gallery">
            <img src={photo(p, i)} alt={`${p.title} photo ${i + 1}`} />
            {n > 1 && (
              <>
                <button className="gal-btn left" onClick={() => setI((i - 1 + n) % n)} aria-label="Previous photo">‹</button>
                <button className="gal-btn right" onClick={() => setI((i + 1) % n)} aria-label="Next photo">›</button>
                <span className="count">{i + 1} / {n}</span>
              </>
            )}
          </div>
        )}
        {n > 1 && (
          <div className="thumbs">
            {p.images.map((src, k) => (
              <img key={src} src={photo(p, k)} alt="" className={k === i ? "on" : ""} onClick={() => setI(k)} />
            ))}
          </div>
        )}
        <div className="prop-price big">{formatPrice(p.price, p.currency)}</div>
        <h2>{p.title}</h2>
        <p className="muted">📍 {[p.address, p.city, p.country].filter(Boolean).join(", ")}</p>
        <div className="specs">
          <span>🏷️ {t(`t_${p.type}` as Key)}</span>
          {p.bedrooms !== null && <span>🛏️ {t("bedrooms", { n: p.bedrooms })}</span>}
          {p.area !== null && <span>📐 {p.area} m²</span>}
        </div>
        {p.description && <p className="desc">{p.description}</p>}
        <ContactBox p={p} user={user} autoUnlock={autoUnlock} onNeedAccount={onNeedAccount} onUnlocked={(x) => { setFull(x); onUnlocked?.(); }} />
        <div className="agency-box">
          <div>
            <span className="muted small">{p.url ? t("foundOn") : t("listedBy")}</span>
            <b>{p.agency.name}</b>
            <span className="muted small">{[p.agency.city, p.agency.country].filter(Boolean).join(", ")}</span>
          </div>
          <Link className="btn sm" href={`/agency/${p.agency.id}`}>{t("allFromAgency")}</Link>
        </div>
      </div>
    </div>
  );
}
