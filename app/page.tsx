"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HoursPad from "@/components/HoursPad";
import PropertyCard from "@/components/PropertyCard";
import PropertyModal from "@/components/PropertyModal";
import SiteShell from "@/components/SiteShell";
import type { PropertyWithAgency } from "@/components/types";
import { useT } from "@/lib/i18n";
import { track } from "@/lib/track";

interface Stats {
  properties: number;
  agencies: number;
  countries: number;
  sample: PropertyWithAgency[];
}

const PRO_SEARCHES = 1000;

/** The home page: what Search to Sold is, free vs Pro, agencies list for free, then a button to the globe (/search). */
export default function Home() {
  const { t, lang } = useT();
  const [s, setS] = useState<Stats | null>(null);
  const [open, setOpen] = useState<PropertyWithAgency | null>(null);
  const [auth, setAuth] = useState(false);
  const [pending, setPending] = useState<PropertyWithAgency | null>(null);
  const [auto, setAuto] = useState(false);
  const [wantPro, setWantPro] = useState(false);
  // The Pro button goes straight to the payment; the search page is the fallback, where the same button exists.
  const buyPro = async () => {
    const d = await fetch("/api/checkout", { method: "POST" }).then((r) => r.json()).catch(() => ({}));
    window.location.href = d.url ?? "/search";
  };
  useEffect(() => {
    track("home");
    fetch("/api/public-stats").then((r) => r.json()).then(setS).catch(() => {});
  }, []);
  const n = (x?: number) => (x ? x.toLocaleString(lang) : "…");

  return (
    <SiteShell showAuth={auth} setShowAuth={(v) => { setAuth(v); if (!v) { setPending(null); setWantPro(false); } }} onSignedIn={(u) => {
      if (u.role === "agency") return false;
      if (wantPro) { buyPro(); return true; }
      if (!pending) return false;
      setAuto(true);
      setOpen(pending);
      return true;
    }}>
      {(user, refresh) => (
        <main className="landing">
          <section className="l-hero">
            <h1>
              {t("l_h1a")} <span className="grad">{t("l_h1b")}</span>
            </h1>
            <p className="l-sub">{t("l_sub")}</p>
            <HoursPad />
            <div className="l-ctas">
              <Link className="btn primary big" href="/search">{t("l_cta")}</Link>
              <Link className="btn big" href="/agencies">🏢 {t("l_ctaAgency")}</Link>
            </div>
            <p className="muted small">🎁 {t("l_free3")}</p>
          </section>

          {!!s?.sample?.length && (
            <section className="l-block">
              <h2>{t("l_sampleTitle")}</h2>
              <p className="muted">{t("l_sampleNote")}</p>
              <div className="l-sample">
                {s.sample.map((p) => <PropertyCard key={p.id} p={p} onOpen={() => { setAuto(false); setOpen(p); }} showAgency={false} />)}
              </div>
            </section>
          )}

          <section className="stats l-stats">
            <div><b>{n(s?.properties)}</b><span>{t("l_statProps")}</span></div>
            <div><b>{n(s?.agencies)}</b><span>{t("l_statAgencies")}</span></div>
            <div><b>{n(s?.countries)}</b><span>{t("l_statCountries")}</span></div>
            <div><b>🤖 +</b><span>{t("l_statDaily")}</span></div>
          </section>

          <details className="l-block how">
            <summary>{t("howTitle")}</summary>
            <div className="how-grid">
              <div><span>🔎</span><b>{t("how1t")}</b><p className="muted small">{t("how1")}</p></div>
              <div><span>🔒</span><b>{t("how2t")}</b><p className="muted small">{t("how2")}</p></div>
              <div><span>🏢</span><b>{t("how3t")}</b><p className="muted small">{t("how3")}</p></div>
              <div><span>🌍</span><b>{t("how4t")}</b><p className="muted small">{t("how4")}</p></div>
            </div>
          </details>

          <section className="l-block">
            <h2>{t("l_planTitle")}</h2>
            <div className="l-plans">
              <div className="l-plan">
                <h3>{t("l_freeName")}</h3>
                <p className="l-price">{t("l_freePrice")}</p>
                <ul>
                  <li>✅ {t("l_f1")}</li>
                  <li>✅ {t("l_f2")}</li>
                  <li>✅ {t("l_f3")}</li>
                  <li>🎁 {t("l_f4")}</li>
                </ul>
                <Link className="btn" href="/search">{t("l_cta")}</Link>
              </div>
              <div className="l-plan pro">
                <h3>⭐ {t("l_proName")}</h3>
                <p className="l-price">{t("l_proPrice")}</p>
                <ul>
                  <li>✅ {t("l_p1", { n: PRO_SEARCHES.toLocaleString(lang) })}</li>
                  <li>✅ {t("l_p2")}</li>
                  <li>✅ {t("l_p3")}</li>
                  <li>✅ {t("l_p4")}</li>
                </ul>
                <button className="btn primary" onClick={() => { if (user) buyPro(); else { setWantPro(true); setAuth(true); } }}>{t("l_proBtn")}</button>
              </div>
            </div>
          </section>

          <section className="l-block l-agency">
            <h2>🏢 {t("l_agTitle")}</h2>
            <p className="muted">{t("l_agText")}</p>
            <Link className="btn primary" href="/agencies">{t("l_agBtn")}</Link>
          </section>

          <section className="trust">
            <svg width="44" height="20" viewBox="0 0 44 20" aria-hidden="true"><rect width="44" height="20" rx="5" fill="#635bff" /><text x="22" y="14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">stripe</text></svg>
            <div>
              <b>🔐 {t("stripeTitle")}</b>
              <p className="muted small">{t("stripeText")}</p>
            </div>
          </section>

          <section className="l-final">
            <h2>{t("l_finalTitle")}</h2>
            <Link className="btn primary big" href="/search">{t("l_finalBtn")}</Link>
          </section>
          {open && <PropertyModal key={open.id} p={open} user={user} autoUnlock={auto} onClose={() => setOpen(null)} onUnlocked={refresh} onNeedAccount={() => { setPending(open); setOpen(null); setAuth(true); }} />}
        </main>
      )}
    </SiteShell>
  );
}
