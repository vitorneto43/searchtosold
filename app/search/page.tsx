"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import PropertyCard from "@/components/PropertyCard";
import PropertyModal from "@/components/PropertyModal";
import { useAccount } from "@/components/useAccount";
import { CURRENCIES, PROPERTY_TYPES } from "@/lib/property-constants";
import { useT, type Key } from "@/lib/i18n";
import type { PropertyWithAgency, PublicUser } from "@/components/types";

const GlobeView = dynamic(() => import("@/components/GlobeView"), {
  ssr: false,
  loading: () => <div className="globe-wrap globe-loading">🌍…</div>,
});

const EXAMPLES: Key[] = ["ex1", "ex2", "ex3", "ex4"];

export default function Home() {
  const acc = useAccount();
  const { user } = acc;
  const { t } = useT();
  const [authRole, setAuthRole] = useState<"investor" | "agency">("investor");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [minBedrooms, setMinBedrooms] = useState("");
  const [results, setResults] = useState<PropertyWithAgency[]>([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [open, setOpen] = useState<PropertyWithAgency | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [needsUpgrade, setNeedsUpgrade] = useState(false);
  const [guestLeft, setGuestLeft] = useState<number | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [placeInfo, setPlaceInfo] = useState<{ unknown: boolean; name: string | null }>({ unknown: false, name: null });
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    if (checkout === "success") {
      setNotice("Payment received! Pro is being activated. It can take a few seconds.");
      setTimeout(acc.refresh, 3000);
      setTimeout(acc.refresh, 8000);
    } else if (checkout === "cancelled") {
      setNotice("Checkout cancelled. You can upgrade any time.");
    }
    if (checkout) window.history.replaceState({}, "", "/search");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runSearchRef = useRef<((quiet: boolean | "retry") => void) | null>(null);
  useEffect(() => () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); }, []);

  async function runSearch(q: string, who: PublicUser | null = user, quiet: boolean | "retry" = false) {
    runSearchRef.current = (silent) => runSearch(q, who, silent);
    if (!quiet) {
      setLoading(true);
      setSelected(null);
    }
    setError("");
    setNeedsUpgrade(false);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, type, maxPrice, currency, minBedrooms }),
      });
      const data = await res.json().catch(() => ({ error: t("searchFailed") }));
      if (res.status === 401 && data.code === "login_required") {
        setError(t("loginRequired"));
        setAuthRole("investor");
        acc.setShowAuth(true);
        return;
      }
      if (typeof data.guestSearchesLeft === "number") setGuestLeft(data.guestSearchesLeft);
      if (res.status === 402) {
        setNeedsUpgrade(data.code === "free_limit");
        setError(data.code === "free_limit" ? t("freeLimit") : data.code === "pro_limit" ? t("proLimit") : data.error);
        return;
      }
      if (!res.ok) throw new Error(data.error);
      setResults(data.results);
      setSearched(true);
      setPlaceInfo({ unknown: !!data.unknownPlace, name: data.place ?? null });
      // The robot is collecting more listings around this place: show them a minute later (same search is free).
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      setCollecting(!!data.collecting && !quiet);
      if (data.collecting && !quiet) refreshTimer.current = setTimeout(() => runSearchRef.current?.(true), 65_000);
      if (data.user) acc.setUser(data.user);
    } catch (err) {
      if (quiet) {
        // The automatic refresh failed (e.g. a weak connection): try once more later, without showing an error.
        if (quiet !== "retry") refreshTimer.current = setTimeout(() => runSearchRef.current?.("retry"), 30_000);
        return;
      }
      const msg = err instanceof Error ? err.message : "";
      setError(msg === "Failed to fetch" || msg.includes("NetworkError") || msg.includes("Load failed")
        ? t("connectionProblem")
        : msg || t("searchFailed"));
    } finally {
      setLoading(false);
    }
  }

  const exact = results.filter((r) => !r.similar);
  const similar = results.filter((r) => r.similar);

  return (
    <div className="page">
      <Nav
        user={user}
        checked={acc.checked}
        onLogin={() => { setAuthRole("investor"); acc.setShowAuth(true); }}
        onLogout={acc.logout}
        onUpgrade={acc.upgrade}
        onManage={acc.manage}
      />

      {(notice || acc.accountError) && (
        <div className="notice" onClick={() => { setNotice(""); acc.setAccountError(""); }}>
          {notice || acc.accountError}
        </div>
      )}

      <main className="layout">
        <section className="globe-col">
          <GlobeView listings={results} selected={selected} onSelect={(i) => { setSelected(i); setOpen(results[i]); }} />
        </section>

        <section className="panel">
          <h1>
            {t("heroA")} <span className="grad">{t("heroB")}</span>
          </h1>
          <p className="muted">{t("heroText")}</p>

          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query.trim());
            }}
          >
            <input
              placeholder={t("searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={300}
            />
            <div className="filters">
              <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Property type">
                <option value="">{t("anyType")}</option>
                {PROPERTY_TYPES.map((pt) => <option key={pt} value={pt}>{t(`t_${pt}` as Key)}</option>)}
              </select>
              <div className="price-filter">
                <input type="number" min={0} placeholder={t("maxPrice")} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency">
                  {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <select value={minBedrooms} onChange={(e) => setMinBedrooms(e.target.value)} aria-label="Bedrooms">
                <option value="">{t("anyBedrooms")}</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{t("bedroomsPlus", { n })}</option>)}
              </select>
            </div>
            <button className="btn primary" disabled={loading}>{loading ? t("searching") : t("searchBtn")}</button>
          </form>

          {!searched && !loading && (
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => { setQuery(t(ex)); runSearch(t(ex)); }}>{t(ex)}</button>
              ))}
            </div>
          )}

          {!user && acc.checked && (
            <p className="muted small">
              {guestLeft === null ? t("guestHint") : guestLeft > 0 ? t("guestLeft", { n: guestLeft }) : t("guestNone")}
            </p>
          )}

          {error && (
            <div className="error-box">
              <p>{error}</p>
              {needsUpgrade && <button className="btn primary" onClick={acc.upgrade}>{t("unlockPro")}</button>}
            </div>
          )}

          {searched && !loading && (
            <p className="muted small">
              {placeInfo.unknown
                ? t("unknownPlace")
                : exact.length
                  ? placeInfo.name ? t("foundIn", { place: placeInfo.name, n: exact.length }) : t("found", { n: exact.length })
                  : placeInfo.name ? t("noneIn", { place: placeInfo.name }) : t("noneYet")}
            </p>
          )}

          {results.some((r) => r.contactsLocked) && !loading && (
            <div className="notice">
              <p>🔒 <b>{t("lockedTitle")}</b> {t("lockedText")}</p>
              {user ? (
                <button className="btn primary sm" onClick={acc.upgrade}>{t("goPro")}</button>
              ) : (
                <button className="btn primary sm" onClick={() => { setAuthRole("investor"); acc.setShowAuth(true); }}>{t("createToPro")}</button>
              )}
            </div>
          )}

          {collecting && !loading && (
            <p className="notice collecting">
              {t("collecting")}
            </p>
          )}

          <div className="grid">
            {exact.map((p) => {
              const i = results.indexOf(p);
              return <PropertyCard key={p.id} p={p} active={selected === i} onSelect={() => setSelected(i)} onOpen={() => setOpen(p)} />;
            })}
          </div>

          {similar.length > 0 && (
            <>
              <h2 className="sub">{t("similarTitle")}</h2>
              <div className="grid">
                {similar.map((p) => {
                  const i = results.indexOf(p);
                  return <PropertyCard key={p.id} p={p} active={selected === i} onSelect={() => setSelected(i)} onOpen={() => setOpen(p)} />;
                })}
              </div>
            </>
          )}

          {searched && !results.length && !loading && (
            <p className="muted">{t("tryAnother")}</p>
          )}

          <section className="how">
            <h2 className="sub">{t("howTitle")}</h2>
            <div className="how-grid">
              <div><span>🔎</span><b>{t("how1t")}</b><p className="muted small">{t("how1")}</p></div>
              <div><span>🔒</span><b>{t("how2t")}</b><p className="muted small">{t("how2")}</p></div>
              <div><span>🏢</span><b>{t("how3t")}</b><p className="muted small">{t("how3")}</p></div>
              <div><span>🌍</span><b>{t("how4t")}</b><p className="muted small">{t("how4")}</p></div>
            </div>
          </section>

          <div className="agency-cta">
            <b>🏢 {t("agencyTitle")}</b>
            <p className="muted small">{t("agencyText")}</p>
            {user?.role === "agency" ? (
              <a className="btn sm" href="/dashboard">{t("agencyGo")}</a>
            ) : (
              <button className="btn primary sm" onClick={() => { setAuthRole("agency"); acc.setShowAuth(true); }}>{t("agencyBtn")}</button>
            )}
          </div>

          <div className="trust">
            <svg width="44" height="20" viewBox="0 0 44 20" aria-hidden="true"><rect width="44" height="20" rx="5" fill="#635bff" /><text x="22" y="14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">stripe</text></svg>
            <div>
              <b>🔐 {t("stripeTitle")}</b>
              <p className="muted small">{t("stripeText")}</p>
            </div>
          </div>
        </section>
      </main>

      <Footer />

      {open && <PropertyModal p={open} onClose={() => setOpen(null)} />}
      {acc.showAuth && (
        <AuthModal
          initialRole={authRole}
          onClose={() => acc.setShowAuth(false)}
          onDone={(u) => {
            acc.setUser(u);
            acc.setShowAuth(false);
            if (u.role === "agency") window.location.href = "/dashboard";
            else if (query.trim()) runSearch(query.trim(), u);
          }}
        />
      )}
    </div>
  );
}
