"use client";

import { useState } from "react";
import { useAccount } from "./useAccount";
import AuthModal from "./AuthModal";

export default function AccountData() {
  const acc = useAccount();
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string; deleted?: boolean }>({});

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
        <p className="muted small">Search history: none, we don&apos;t keep one. Card details: none, Stripe handles payments.</p>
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
