"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice, photo } from "@/lib/property-constants";
import { useT, type Key } from "@/lib/i18n";
import type { PropertyWithAgency } from "./types";

export default function PropertyCard({
  p,
  active,
  onSelect,
  onOpen,
  showAgency = true,
}: {
  p: PropertyWithAgency;
  active?: boolean;
  onSelect?: () => void;
  onOpen: () => void;
  showAgency?: boolean;
}) {
  const [img, setImg] = useState(0);
  const { t } = useT();
  const facts = [t(`t_${p.type}` as Key), p.bedrooms !== null && t("bd", { n: p.bedrooms }), p.area !== null && `${p.area} m²`].filter(Boolean).join(" · ");
  return (
    <article className={`prop${active ? " active" : ""}`} onMouseEnter={onSelect} onClick={onOpen}>
      <div className="prop-img">
        {img < p.images.length ? (
          <img src={photo(p, img)} alt={p.title} loading="lazy" onError={() => setImg((n) => n + 1)} />
        ) : (
          <div className="noimg">🏠</div>
        )}
        {p.images.length > 1 && <span className="count">📷 {p.images.length}</span>}
        {p.similar && <span className="similar">{t("similar")}</span>}
      </div>
      <div className="prop-body">
        <div className="prop-price">{formatPrice(p.price, p.currency)}</div>
        <h3>{p.title}</h3>
        <p className="muted small">📍 {[p.city, p.country].join(", ")}</p>
        {facts && <p className="facts">{facts}</p>}
        {p.contactsLocked ? (
          p.hasContact && <p className="contact-hint small">{t("contactPro")}</p>
        ) : (p.contact?.whatsapp || p.contact?.phone || p.agency.whatsapp || p.agency.phone || p.contact?.email || p.agency.email) && (
          <p className="contact-hint small">{t("contactAvail")}</p>
        )}
        {showAgency && (
          <Link className="agency-link small" href={`/agency/${p.agency.id}`} onClick={(e) => e.stopPropagation()}>
            🏢 {p.agency.name}
          </Link>
        )}
      </div>
    </article>
  );
}
