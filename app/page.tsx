"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import PropertyCard from "@/components/PropertyCard";
import PropertyModal from "@/components/PropertyModal";
import { useAccount } from "@/components/useAccount";
import { CURRENCIES, PROPERTY_TYPES, typeLabel } from "@/lib/property-constants";
import type { PropertyWithAgency, PublicUser } from "@/components/types";

const GlobeView = dynamic(() => import("@/components/GlobeView"), {
  ssr: false,
  loading: () => <div className="globe-wrap globe-loading">Loading globe…</div>,
});

const EXAMPLES = ["Apartments in Lisbon", "Beach house Florianópolis", "Land in Uruguay", "Commercial Dubai"];

export default function Home() {
  const acc = useAccount();
  const { user } = acc;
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
    if (checkout) window.history.replaceState({}, "", "/");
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
      const data = await res.json().catch(() => ({ error: "The search failed. Please try again." }));
      if (res.status === 401 && data.code === "login_required") {
        setError(data.error);
        setAuthRole("investor");
        acc.setShowAuth(true);
        return;
      }
      if (typeof data.guestSearchesLeft === "number") setGuestLeft(data.guestSearchesLeft);
      if (res.status === 402) {
        setNeedsUpgrade(data.code === "free_limit");
        setError(data.error);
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
        ? "Connection problem. Check your internet and tap Search again."
        : msg || "The search failed. Please try again.");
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
            Properties for sale <span className="grad">all over the world</span>
          </h1>
          <p className="muted">
            Properties for sale from real-estate agency websites around the world, with photos, price and location.
            Search, see them on the globe and open the most similar ones.
          </p>

          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query.trim());
            }}
          >
            <input
              placeholder="City, country or what you are looking for (e.g. apartment Lisbon)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={300}
            />
            <div className="filters">
              <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Property type">
                <option value="">Any type</option>
                {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
              </select>
              <div className="price-filter">
                <input type="number" min={0} placeholder="Max price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency">
                  {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <select value={minBedrooms} onChange={(e) => setMinBedrooms(e.target.value)} aria-label="Bedrooms">
                <option value="">Any bedrooms</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+ bedrooms</option>)}
              </select>
            </div>
            <button className="btn primary" disabled={loading}>{loading ? "Searching…" : "Search properties"}</button>
          </form>

          {!searched && !loading && (
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => { setQuery(ex); runSearch(ex); }}>{ex}</button>
              ))}
            </div>
          )}

          {!user && acc.checked && (
            <p className="muted small">
              {guestLeft === null
                ? "🎁 Try it now: 3 free searches, no account needed. Sellers' contacts with Pro ($5/month)."
                : guestLeft > 0
                  ? `🎁 ${guestLeft} free search${guestLeft === 1 ? "" : "es"} left without an account.`
                  : "Create a free account to keep searching."}
            </p>
          )}

          {error && (
            <div className="error-box">
              <p>{error}</p>
              {needsUpgrade && <button className="btn primary" onClick={acc.upgrade}>Unlock Pro for $5/month</button>}
            </div>
          )}

          {searched && !loading && (
            <p className="muted small">
              {placeInfo.unknown
                ? "We could not find this place on the map. Check the spelling (e.g. \"Madrid, Spain\")."
                : exact.length
                  ? `${exact.length} propert${exact.length === 1 ? "y" : "ies"} found${placeInfo.name ? ` in ${placeInfo.name}` : ""}`
                  : `No properties${placeInfo.name ? ` in ${placeInfo.name}` : ""} for this search yet.`}
            </p>
          )}

          {results.some((r) => r.contactsLocked) && !loading && (
            <div className="notice">
              <p>🔒 <b>Want to talk to the sellers?</b> WhatsApp, phone, e-mail, full address and the original listing are only for <b>Pro</b> members ($5/month).</p>
              {user ? (
                <button className="btn primary sm" onClick={acc.upgrade}>Go Pro</button>
              ) : (
                <button className="btn primary sm" onClick={() => { setAuthRole("investor"); acc.setShowAuth(true); }}>Create a free account to go Pro</button>
              )}
            </div>
          )}

          {collecting && !loading && (
            <p className="notice collecting">
              🤖 Our robot is collecting properties in this area right now. New ones show up here by themselves in about a minute.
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
              <h2 className="sub">Similar properties</h2>
              <div className="grid">
                {similar.map((p) => {
                  const i = results.indexOf(p);
                  return <PropertyCard key={p.id} p={p} active={selected === i} onSelect={() => setSelected(i)} onOpen={() => setOpen(p)} />;
                })}
              </div>
            </>
          )}

          {searched && !results.length && !loading && (
            <p className="muted">Try another city, a wider price, or remove the filters.</p>
          )}

          <div className="agency-cta">
            <b>Are you a real-estate agency?</b>
            <p className="muted small">List your properties for free and show them to investors from all over the world.</p>
            {user?.role === "agency" ? (
              <a className="btn sm" href="/dashboard">Go to my properties →</a>
            ) : (
              <button className="btn sm" onClick={() => { setAuthRole("agency"); acc.setShowAuth(true); }}>List my properties</button>
            )}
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
