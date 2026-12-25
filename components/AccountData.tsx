"use client";

import { useState } from "react";
import { useAccount } from "./useAccount";
import AuthModal from "./AuthModal";

export default function AccountData() {
  const acc = useAccount();
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string; deleted?: boolean }>({});

  const [keepError, setKeepError] = useState("");

  async function toggleKeep() {
    if (!acc.user) return;
    const keep = !acc.user.keepSearches;
    setKeepError("");
    setState({ busy: true });
    const res = await fetch("/api/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keep }) }).catch(() => null);
    setState({});
    if (!res?.ok) return setKeepError("Could not change this now. Please try again.");
    acc.setUser({ ...acc.user, keepSearches: keep });
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setState({ busy: true });
    const res = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setState({ error: data.error || "Could not delete the account." });
    acc.setUser(null);
    setState({ deleted: true });
  }

  if (state.deleted) {
    return <div className="panel"><p className="ok"><strong>✓ Your account and data were deleted.</strong></p><p>Thank you for using Search to Sold.</p></div>;
  }
  if (!acc.checked) return <p className="muted">Loading…</p>;
  if (!acc.user) {
    return (
      <div className="panel">
        <p>Log in to see, download or delete your data.</p>
        <button className="btn primary" onClick={() => acc.setShowAuth(true)}>Log in</button>
        {acc.showAuth && <AuthModal onClose={() => acc.setShowAuth(false)} onDone={(u) => { acc.setUser(u); acc.setShowAuth(false); }} />}
      </div>
    );
  }
  const u = acc.user;
  return (
    <>
      <h2>What we hold about you</h2>
      <div className="panel">
        <p><strong>E-mail:</strong> {u.email}</p>
        {u.name && <p><strong>Name:</strong> {u.name}</p>}
        <p><strong>Account type:</strong> {u.role === "agency" ? "Real-estate agency" : "Investor"}</p>
        {u.agency && <p><strong>Agency:</strong> {u.agency.name} · {u.agency.city}, {u.agency.country}</p>}
        <p><strong>Plan:</strong> {u.plan === "pro" ? "Pro" : "Free"}</p>
        <p className="muted small">Search history: {u.keepSearches ? "the last 20, because you turned it on below" : "none, we don't keep one unless you ask"}. Card details: none, Stripe handles payments.</p>
      </div>

      <h2>Keep my searches</h2>
      <div className="panel">
        <p>{u.keepSearches ? "Your next searches are being kept, so you can compare properties and create reports with maps and charts." : "Turn this on to compare the properties you find and create reports with maps and charts. It only counts from now on."}</p>
        <p className="muted small">We keep the last 20 searches for up to 180 days. Turning it off erases them at once.</p>
        {keepError && <p className="error">{keepError}</p>}
        <div className="filters">
          <button className={u.keepSearches ? "btn" : "btn primary"} disabled={state.busy} onClick={toggleKeep}>{u.keepSearches ? "Stop and erase them" : "Keep my searches"}</button>
          {u.keepSearches && <a className="btn primary" href="https://www.veigasoftwares.com.br/ant/?em=Search%20to%20Sold&amp;pedido=Junte%20as%20minhas%20pesquisas%20de%20im%C3%B3veis%20num%20relat%C3%B3rio%20com%20mapa%2C%20gr%C3%A1ficos%2C%20pr%C3%B3s%20e%20contras" target="_blank" rel="noopener">Create a report with ANT</a>}
        </div>
      </div>

      <h2>Download a copy</h2>
      <div className="panel">
        <p>Get all your data in a file you can keep or take to another service.</p>
        <a className="btn" href="/api/account/export" download>⬇ Download my data (JSON)</a>
      </div>

      {u.plan === "pro" && (
        <>
          <h2>Pro plan</h2>
          <div className="panel">
            <p>Change your card, see invoices or cancel your plan.</p>
            <button className="btn" onClick={acc.manage}>Manage plan</button>
          </div>
        </>
      )}

      <h2>Delete my account</h2>
      <form className="panel" onSubmit={remove}>
        <p>
          This erases your account{u.role === "agency" ? " and all the properties you listed" : ""}
          {u.plan === "pro" ? " and cancels your Pro plan" : ""}. It cannot be undone.
        </p>
        <input type="password" required placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <input required placeholder='Type DELETE to confirm' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        {state.error && <p className="error">{state.error}</p>}
        <button className="btn" style={{ borderColor: "#ef4444", color: "#fca5a5" }} disabled={state.busy || confirmText.trim().toUpperCase() !== "DELETE"}>
          {state.busy ? "Deleting…" : "Delete my account forever"}
        </button>
      </form>
    </>
  );
}
