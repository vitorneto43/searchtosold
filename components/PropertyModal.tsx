"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice, typeLabel } from "@/lib/property-constants";
import type { PropertyWithAgency } from "./types";

export default function PropertyModal({ p, onClose }: { p: PropertyWithAgency; onClose: () => void }) {
  const [i, setI] = useState(0);
  const n = p.images.length;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>
        {n > 0 && (
          <div className="gallery">
            <img src={p.images[i]} alt={`${p.title} photo ${i + 1}`} referrerPolicy="no-referrer" />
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
              <img key={src} src={src} alt="" referrerPolicy="no-referrer" className={k === i ? "on" : ""} onClick={() => setI(k)} />
            ))}
          </div>
        )}
        <div className="prop-price big">{formatPrice(p.price, p.currency)}</div>
        <h2>{p.title}</h2>
        <p className="muted">📍 {[p.address, p.city, p.country].filter(Boolean).join(", ")}</p>
        <div className="specs">
          <span>🏷️ {typeLabel(p.type)}</span>
          {p.bedrooms !== null && <span>🛏️ {p.bedrooms} bedrooms</span>}
          {p.area !== null && <span>📐 {p.area} m²</span>}
        </div>
        {p.description && <p className="desc">{p.description}</p>}
        {p.url && (
          <a className="btn primary" href={`/go/${p.id}`} target="_blank" rel="noopener sponsored">
            See the full listing on {p.agency.website ? new URL(p.agency.website).host.replace(/^www\./, "") : "the agency site"} ↗
          </a>
        )}
        <div className="agency-box">
          <div>
            <span className="muted small">{p.url ? "Found on" : "Listed by"}</span>
            <b>{p.agency.name}</b>
            <span className="muted small">{[p.agency.city, p.agency.country].filter(Boolean).join(", ")}</span>
          </div>
          <Link className="btn sm" href={`/agency/${p.agency.id}`}>All properties from this agency →</Link>
        </div>
      </div>
    </div>
  );
}
