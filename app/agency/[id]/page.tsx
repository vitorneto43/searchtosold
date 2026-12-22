"use client";

import { useEffect, useState, use } from "react";
import AuthModal from "@/components/AuthModal";
import SafeGlobe from "@/components/SafeGlobe";
import Nav from "@/components/Nav";
import PropertyCard from "@/components/PropertyCard";
import PropertyModal from "@/components/PropertyModal";
import { useAccount } from "@/components/useAccount";
import type { Agency, PropertyWithAgency } from "@/components/types";

export default function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const acc = useAccount();
  const [agency, setAgency] = useState<Agency | null>(null);
  const [props, setProps] = useState<PropertyWithAgency[]>([]);
  const [missing, setMissing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [open, setOpen] = useState<PropertyWithAgency | null>(null);
  const [pending, setPending] = useState<PropertyWithAgency | null>(null);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    fetch(`/api/agency/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setAgency(d.agency); setProps(d.properties); })
      .catch(() => setMissing(true));
  }, [id]);

  return (
    <div className="page">
      <Nav user={acc.user} checked={acc.checked} onLogin={() => acc.setShowAuth(true)} onLogout={acc.logout} onUpgrade={acc.upgrade} onManage={acc.manage} />
      <main className="layout">
        <section className="globe-col">
          <SafeGlobe listings={props} selected={selected} onSelect={(i) => { setSelected(i); setOpen(props[i]); }} />
        </section>
        <section className="panel">
          {missing && <p className="muted">Agency not found.</p>}
          {agency && (
            <>
              <p className="muted small">Real-estate agency</p>
              <h1>🏢 {agency.name}</h1>
              <p className="muted">
                {[agency.city, agency.country].filter(Boolean).join(", ")}
                {agency.website && (
                  <> · <a href={agency.website} target="_blank" rel="noopener noreferrer nofollow">Website</a></>
                )}
              </p>
              <p className="muted small">{props.length} propert{props.length === 1 ? "y" : "ies"} for sale</p>
              <div className="grid">
                {props.map((p, i) => (
                  <PropertyCard key={p.id} p={p} showAgency={false} active={selected === i} onSelect={() => setSelected(i)} onOpen={() => setOpen(p)} />
                ))}
              </div>
            </>
          )}
        </section>
      </main>
      {open && <PropertyModal key={open.id} p={open} user={acc.user} autoUnlock={auto} onClose={() => { setOpen(null); setAuto(false); }} onUnlocked={acc.refresh} onNeedAccount={() => { setPending(open); setOpen(null); acc.setShowAuth(true); }} />}
      {acc.showAuth && (
        <AuthModal onClose={() => { acc.setShowAuth(false); setPending(null); }} onDone={(u) => { acc.setUser(u); acc.setShowAuth(false); if (pending) { setAuto(true); setOpen(pending); setPending(null); } }} />
      )}
    </div>
  );
}
