"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import ListingCard from "@/components/ListingCard";
import type { Listing, PublicUser } from "@/components/types";

const GlobeView = dynamic(() => import("@/components/GlobeView"), {
  ssr: false,
  loading: () => <div className="globe-wrap globe-loading">Loading globe…</div>,
});

const EXAMPLES = [
  "Apartments in Lisbon under €400,000 with rental potential",
  "Beachfront villas for sale in Florianópolis, Brazil",
  "Office buildings for sale in Dubai Business Bay",
  "Farmland for sale in Uruguay over 100 hectares",
];

const LOADING_STEPS = [
  "Searching real-estate agencies around the world…",
  "Reading listings and agency pages…",
  "Comparing prices and locations…",
  "Placing the properties on the globe…",
];

export default function Home() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [query, setQuery] = useState("");
  const [listings, setListings] = useState<Listing[]>([]);
  const [overview, setOverview] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [needsUpgrade, setNeedsUpgrade] = useState(false);
  const [notice, setNotice] = useState("");

  const refreshUser = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    const data = await res.json().catch(() => ({ user: null }));
    setUser(data.user);
    setChecked(true);
    return data.user as PublicUser | null;
  }, []);

  useEffect(() => {
    refreshUser();
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    if (checkout === "success") {
      setNotice("Payment received! Pro is being activated. It can take a few seconds.");
      // The Stripe webhook may land a moment after the redirect.
      setTimeout(refreshUser, 3000);
      setTimeout(refreshUser, 8000);
    } else if (checkout === "cancelled") {
      setNotice("Checkout cancelled. You can upgrade any time.");
    }
    if (checkout) window.history.replaceState({}, "", "/");
  }, [refreshUser]);

  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)), 9000);
    return () => clearInterval(t);
  }, [loading]);

  async function runSearch(q: string, who: PublicUser | null = user) {
    if (!who) {
      setShowAuth(true);
      return;
    }
    setLoading(true);
    setError("");
    setNeedsUpgrade(false);
    setSelected(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json().catch(() => ({ error: "The search failed. Please try again." }));
      if (res.status === 402) {
        setNeedsUpgrade(data.code === "free_limit");
        setError(data.error);
        return;
      }
      if (!res.ok) throw new Error(data.error);
      setListings(data.listings);
      setOverview(data.overview);
      if (data.user) setUser(data.user);
      if (!data.listings.length) setError("No properties found. Try another city or a wider budget.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The search failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function goTo(path: "/api/checkout" | "/api/portal") {
    const res = await fetch(path, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.url) window.location.href = data.url;
    else setError(data.error ?? "Could not open the payment page.");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setListings([]);
    setOverview("");
  }

  const searchesLeft =
    user?.plan === "pro" ? `${user.proSearchesLeftThisMonth} searches left this month` : `${user?.freeSearchesLeft ?? 3} free searches left`;

  return (
    <div className="page">
      <header className="nav">
        <div className="brand">
          <span className="logo">🌎</span> Search to Sold
        </div>
        <div className="nav-right">
          {checked && user && (
            <>
              <span className={`plan ${user.plan}`}>{user.plan === "pro" ? "PRO" : "FREE"}</span>
              <span className="muted small hide-sm">{searchesLeft}</span>
              {user.plan === "pro" ? (
                <button className="btn sm" onClick={() => goTo("/api/portal")}>Manage plan</button>
              ) : (
                <button className="btn primary sm" onClick={() => goTo("/api/checkout")}>Upgrade $5/mo</button>
              )}
              <button className="linkish small" onClick={logout}>Log out</button>
            </>
          )}
          {checked && !user && (
            <button className="btn primary sm" onClick={() => setShowAuth(true)}>Log in / Sign up</button>
          )}
        </div>
      </header>

      {notice && (
        <div className="notice" onClick={() => setNotice("")}>
          {notice}
        </div>
      )}

      <main className="layout">
        <section className="globe-col">
          <GlobeView listings={listings} selected={selected} onSelect={setSelected} />
        </section>

        <section className="panel">
          <h1>
            Find properties for sale <span className="grad">anywhere in the world</span>
          </h1>
          <p className="muted">
            Tell the AI what you want to invest in. Search to Sold searches real-estate agencies worldwide, shows the
            properties on the globe and gives you the agency contacts.
          </p>

          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) runSearch(query.trim());
            }}
          >
            <textarea
              rows={2}
              placeholder="e.g. 2-bedroom apartments in Madrid under €350,000 for rental income"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (query.trim()) runSearch(query.trim());
                }
              }}
              maxLength={500}
            />
            <button className="btn primary" disabled={loading || !query.trim()}>
              {loading ? "Searching…" : "Search with AI"}
            </button>
          </form>

          {!listings.length && !loading && (
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => { setQuery(ex); runSearch(ex); }}>
                  {ex}
                </button>
              ))}
            </div>
          )}

          {!user && checked && (
            <p className="muted small">🎁 3 free searches when you create an account. Then $5/month for Pro.</p>
          )}

          {loading && (
            <div className="loading">
              <div className="spinner" />
              <div>
                <b>{LOADING_STEPS[step]}</b>
                <p className="muted small">This usually takes 30 to 90 seconds.</p>
              </div>
            </div>
          )}

          {error && (
            <div className="error-box">
              <p>{error}</p>
              {needsUpgrade && (
                <button className="btn primary" onClick={() => goTo("/api/checkout")}>
                  Unlock Pro for $5/month
                </button>
              )}
            </div>
          )}

          {overview && !loading && <p className="overview">{overview}</p>}

          <div className="results">
            {listings.map((l, i) => (
              <ListingCard key={`${l.listing_url}-${i}`} listing={l} active={selected === i} onSelect={() => setSelected(i)} />
            ))}
          </div>

          {listings.length > 0 && (
            <p className="muted small disclaimer">
              Results are found by AI on public websites and may be out of date. Always confirm details with the agency
              before investing.
            </p>
          )}
        </section>
      </main>

      <footer className="footer muted small">
        © {new Date().getFullYear()} Search to Sold · Built by{" "}
        <a href="https://www.veigasoftwares.com.br" target="_blank" rel="noopener">Veiga Softwares</a>
      </footer>

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onDone={(u) => {
            setUser(u);
            setShowAuth(false);
            if (query.trim()) runSearch(query.trim(), u);
          }}
        />
      )}
    </div>
  );
}
