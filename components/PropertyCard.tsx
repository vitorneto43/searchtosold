"use client";

import Link from "next/link";
import { formatPrice, typeLabel } from "@/lib/property-constants";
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
  const facts = [typeLabel(p.type), p.bedrooms !== null && `${p.bedrooms} bd`, p.area !== null && `${p.area} m²`].filter(Boolean).join(" · ");
  return (
    <article className={`prop${active ? " active" : ""}`} onMouseEnter={onSelect} onClick={onOpen}>
      <div className="prop-img">
        {p.images[0] ? <img src={p.images[0]} alt={p.title} loading="lazy" referrerPolicy="no-referrer" onError={(e) => ((e.currentTarget.style.visibility = "hidden"))} /> : <div className="noimg">No photo</div>}
        {p.images.length > 1 && <span className="count">📷 {p.images.length}</span>}
        {p.similar && <span className="similar">Similar</span>}
      </div>
      <div className="prop-body">
        <div className="prop-price">{formatPrice(p.price, p.currency)}</div>
        <h3>{p.title}</h3>
        <p className="muted small">📍 {[p.city, p.country].join(", ")}</p>
        {facts && <p className="facts">{facts}</p>}
        {p.url && (
          <a className="source-link small" href={`/go/${p.id}`} target="_blank" rel="noopener sponsored" onClick={(e) => e.stopPropagation()}>
            View listing ↗
          </a>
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
