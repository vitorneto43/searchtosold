"use client";

import type { Listing } from "./types";

function contactHref(l: Listing): string {
  const subject = `Investor inquiry: ${l.title}`;
  const body = [
    `Hello${l.agency_name ? ` ${l.agency_name}` : ""},`,
    "",
    `I am an investor interested in this property: ${l.title}${l.price ? ` (${l.price})` : ""}.`,
    l.listing_url ? `Listing: ${l.listing_url}` : "",
    "",
    "Could you send me more details, availability and the next steps to buy?",
    "",
    "Found via Search to Sold.",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
  return `mailto:${l.agency_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function ListingCard({
  listing: l,
  active,
  onSelect,
}: {
  listing: Listing;
  active: boolean;
  onSelect: () => void;
}) {
  const facts = [l.property_type, l.bedrooms && `${l.bedrooms} bd`, l.area].filter(Boolean).join(" · ");
  return (
    <article className={`listing${active ? " active" : ""}`} onClick={onSelect}>
      <div className="listing-top">
        <div>
          <h3>{l.title}</h3>
          <p className="muted small">📍 {[l.address, l.city, l.country].filter(Boolean).join(", ")}</p>
        </div>
        {l.price && <span className="price">{l.price}</span>}
      </div>
      {facts && <p className="facts">{facts}</p>}
      {l.summary && <p className="summary">{l.summary}</p>}
      <div className="agency">
        <span className="muted small">Agency</span>
        <b>{l.agency_name || "Not listed"}</b>
        {l.agency_phone && <a href={`tel:${l.agency_phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()}>📞 {l.agency_phone}</a>}
      </div>
      <div className="actions" onClick={(e) => e.stopPropagation()}>
        {l.agency_email && <a className="btn primary sm" href={contactHref(l)}>✉️ Contact agency</a>}
        {l.agency_website && (
          <a className="btn sm" href={l.agency_website} target="_blank" rel="noopener noreferrer nofollow">Agency site</a>
        )}
        {l.listing_url && (
          <a className="btn sm" href={l.listing_url} target="_blank" rel="noopener noreferrer nofollow">View listing →</a>
        )}
      </div>
    </article>
  );
}
