"use client";

import { useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import PropertyForm from "@/components/PropertyForm";
import { useAccount } from "@/components/useAccount";
import { formatPrice } from "@/lib/property-constants";
import type { Property } from "@/components/types";

export default function Dashboard() {
  const acc = useAccount();
  const { user } = acc;
  const [props, setProps] = useState<Property[]>([]);
  const [editing, setEditing] = useState<Property | "new" | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (user?.role !== "agency") return;
    fetch("/api/properties", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { setProps(d.properties ?? []); setLoaded(true); });
  }, [user]);

  async function remove(p: Property) {
    if (!confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/properties/${p.id}`, { method: "DELETE" });
    if (res.ok) setProps((list) => list.filter((x) => x.id !== p.id));
  }

  return (
    <div className="page">
      <Nav user={user} checked={acc.checked} onLogin={() => acc.setShowAuth(true)} onLogout={acc.logout} onUpgrade={acc.upgrade} onManage={acc.manage} />
      <main className="dash">
        {acc.checked && !user && (
          <div className="empty">
            <h1>List your properties for free</h1>
            <p className="muted">Create an agency account to show your properties to investors from all over the world.</p>
            <button className="btn primary" onClick={() => acc.setShowAuth(true)}>Create agency account</button>
          </div>
        )}
        {user && user.role !== "agency" && (
          <div className="empty">
            <h1>This area is for real-estate agencies</h1>
            <p className="muted">Your account is an investor account. <a href="/search">Go to the search</a>.</p>
          </div>
        )}
        {user?.role === "agency" && (
          <>
            <div className="dash-head">
              <div>
                <h1>{user.agency?.name}</h1>
                <p className="muted">{[user.agency?.city, user.agency?.country].filter(Boolean).join(", ")} · {props.length} propert{props.length === 1 ? "y" : "ies"} listed</p>
              </div>
              <div className="actions">
                <a className="btn sm" href={`/agency/${user.id}`}>See my public page</a>
                {!editing && <button className="btn primary sm" onClick={() => setEditing("new")}>+ Add property</button>}
              </div>
            </div>

            {editing && (
              <PropertyForm
                property={editing === "new" ? null : editing}
                onCancel={() => setEditing(null)}
                onSaved={(p) => {
                  setProps((list) => [p, ...list.filter((x) => x.id !== p.id)]);
                  setEditing(null);
                }}
              />
            )}

            {loaded && !props.length && !editing && (
              <div className="empty">
                <p>You have no properties listed yet.</p>
                <button className="btn primary" onClick={() => setEditing("new")}>Add your first property</button>
              </div>
            )}

            <div className="dash-list">
              {props.map((p) => (
                <div key={p.id} className="dash-item">
                  {p.images[0] && <img src={p.images[0]} alt="" />}
                  <div className="dash-info">
                    <b>{p.title}</b>
                    <span className="muted small">{formatPrice(p.price, p.currency)} · {p.city}, {p.country} · {p.images.length} {p.images.length === 1 ? "photo" : "photos"}</span>
                  </div>
                  <div className="actions">
                    <button className="btn sm" onClick={() => { setEditing(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                    <button className="btn sm danger" onClick={() => remove(p)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      <Footer />
      {acc.showAuth && (
        <AuthModal initialRole="agency" onClose={() => acc.setShowAuth(false)} onDone={(u) => { acc.setUser(u); acc.setShowAuth(false); }} />
      )}
    </div>
  );
}
