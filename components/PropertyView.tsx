"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ContactBox from "./ContactBox";
import SiteShell from "./SiteShell";
import type { PropertyWithAgency } from "./types";
import { formatPrice } from "@/lib/property-constants";
import { useT, type Key } from "@/lib/i18n";
import { track } from "@/lib/track";

/** One property with its own address, to open from a city page or to share. */
export default function PropertyView({ p: given, crawled, city }: { p: PropertyWithAgency; crawled: boolean; city: { name: string; path: string } | null }) {
  const { t } = useT();
  const [full, setFull] = useState<PropertyWithAgency | null>(null);
  const [auth, setAuth] = useState(false);
  const [auto, setAuto] = useState(false);
  const [bad, setBad] = useState<number[]>([]);
  useEffect(() => track("property"), []);
  const p = full ?? given;
  const src = (i: number) => (crawled ? `/api/img/${p.id}/${i}` : p.images[i]);
  const photos = p.images.map((_, i) => i).filter((i) => !bad.includes(i));
  return (
    <SiteShell showAuth={auth} setShowAuth={setAuth} onSignedIn={(u) => { if (u.role === "agency") return false; setAuto(true); return true; }}>
      {(user, refresh) => (
        <main className="landing prop-page">
          {city && <p className="small"><Link href={city.path}>← {city.name}</Link></p>}
          <div className="prop-photos">
            {photos.map((i) => <img key={i} src={src(i)} alt={`${p.title} ${i + 1}`} loading={i < 2 ? "eager" : "lazy"} onError={() => setBad((b) => [...b, i])} />)}
          </div>
          <div className="prop-price big">{formatPrice(p.price, p.currency)}</div>
          <h1>{p.title}</h1>
          <p className="muted">📍 {[p.address, p.city, p.country].filter(Boolean).join(", ")}</p>
          <p>{[t(`t_${p.type}` as Key), p.bedrooms !== null && t("bd", { n: p.bedrooms }), p.area !== null && `${p.area} m²`].filter(Boolean).join(" · ")}</p>
          <ContactBox p={p} user={user} autoUnlock={auto} onNeedAccount={() => setAuth(true)} onUnlocked={(x) => { setFull(x); refresh(); }} />
          {p.description && <p className="desc">{p.description}</p>}
        </main>
      )}
    </SiteShell>
  );
}
