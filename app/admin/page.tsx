"use client";

import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import { useAccount } from "@/components/useAccount";
import type { Source } from "@/lib/sources";

export default function Admin() {
  const acc = useAccount();
  const { user } = acc;
  const [rows, setRows] = useState<Source[]>([]);
  const [city, setCity] = useState("");
  const [site, setSite] = useState({ name: "", startUrl: "", country: "" });
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState<"with" | "all">("with");

  const load = useCallback(async () => {
    const d = await fetch("/api/admin/sources", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    setRows(d.sources ?? []);
  }, []);
  useEffect(() => {
    if (user?.admin) load();
  }, [user, load]);

  async function call(url: string, body?: unknown, method = "POST") {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, d };
  }

  async function discover(e: React.FormEvent) {
    e.preventDefault();
    setBusy("discover");
    setMsg(`Procurando imobiliárias em ${city}…`);
    const { ok, d } = await call("/api/admin/discover", { city });
    setBusy("");
    setMsg(ok ? `${city}: ${d.found} imobiliárias com site encontradas, ${d.added} novas. O robô vai ler os sites delas.` : d.error);
    load();
  }

  async function addSite(e: React.FormEvent) {
    e.preventDefault();
    const { ok, d } = await call("/api/admin/sources", { ...site, maxPages: 300 });
    setMsg(ok ? "Site adicionado." : d.error);
    if (ok) setSite({ name: "", startUrl: "", country: "" });
    load();
  }

  async function crawl(r: Source) {
    setBusy(r.id);
    setMsg(`Lendo ${r.name}… (até 1 minuto)`);
    const { ok, d } = await call(`/api/admin/sources/${r.id}/crawl`);
    setBusy("");
    setMsg(ok ? `${r.name}: ${d.result?.status}` : d.error ?? "Falhou.");
    load();
  }

  async function remove(r: Source) {
    if (!confirm(`Remover "${r.name}" e os ${r.listings} imóveis dele?`)) return;
    await call(`/api/admin/sources/${r.id}`, undefined, "DELETE");
    load();
  }

  const total = rows.reduce((a, r) => a + r.listings, 0);
  const shown = (filter === "with" ? rows.filter((r) => r.listings > 0) : rows).sort((a, b) => b.listings - a.listings).slice(0, 300);

  return (
    <div className="page">
      <Nav user={user} checked={acc.checked} onLogin={() => acc.setShowAuth(true)} onLogout={acc.logout} onUpgrade={acc.upgrade} onManage={acc.manage} />
      <main className="dash">
        {acc.checked && !user?.admin && (
          <div className="empty">
            <h1>Área restrita</h1>
            <p className="muted">Entre com o e-mail que está em ADMIN_EMAILS na Vercel.</p>
            {!user && <button className="btn primary" onClick={() => acc.setShowAuth(true)}>Entrar</button>}
          </div>
        )}

        {user?.admin && (
          <>
            <div className="dash-head">
              <div>
                <h1>Robô de imóveis</h1>
                <p className="muted">
                  Tudo automático: o robô acha as imobiliárias no mapa (OpenStreetMap) e lê os imóveis dos sites delas todo dia.
                  Quando alguém pesquisa uma cidade com poucos imóveis, ele vai buscar lá na hora.
                </p>
              </div>
            </div>

            <SupportInbox />

            <div className="stats">
              <div><b>{total}</b><span>imóveis</span></div>
              <div><b>{rows.filter((r) => r.listings > 0).length}</b><span>imobiliárias com imóveis</span></div>
              <div><b>{rows.filter((r) => r.enabled && !r.lastRunAt).length}</b><span>na fila para ler</span></div>
              <div><b>{rows.length}</b><span>sites encontrados</span></div>
            </div>

            <form className="pform" onSubmit={discover}>
              <h2>Quer acelerar uma cidade? <span className="muted small">(opcional)</span></h2>
              <div className="row2">
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ex.: Recife, Brasil" required />
                <button className="btn primary" disabled={busy === "discover"}>{busy === "discover" ? "Procurando…" : "Achar imobiliárias"}</button>
              </div>
            </form>

            <details className="pform">
              <summary>Adicionar um site na mão (opcional)</summary>
              <form onSubmit={addSite} className="row3" style={{ marginTop: 12 }}>
                <input value={site.name} onChange={(e) => setSite({ ...site, name: e.target.value })} placeholder="Nome" required />
                <input value={site.startUrl} onChange={(e) => setSite({ ...site, startUrl: e.target.value })} placeholder="https://site.com.br" required />
                <input value={site.country} onChange={(e) => setSite({ ...site, country: e.target.value })} placeholder="País (ex.: Brazil)" />
                <button className="btn">Adicionar</button>
              </form>
            </details>

            {msg && <p className="notice">{msg}</p>}

            <div className="tabs" style={{ maxWidth: 420 }}>
              <button className={filter === "with" ? "on" : ""} onClick={() => setFilter("with")}>Com imóveis</button>
              <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>Todos os sites</button>
            </div>

            <div className="dash-list">
              {shown.length === 0 && <p className="muted">Nada ainda. O robô roda todo dia; você também pode acelerar uma cidade acima.</p>}
              {shown.map((r) => (
                <div key={r.id} className="dash-item">
                  <div className="dash-info">
                    <b>
                      {r.name} {!r.enabled && <span className="muted small">(desligado: sem imóveis legíveis)</span>}
                    </b>
                    <a className="muted small" href={r.startUrl} target="_blank" rel="noopener noreferrer">{r.startUrl}</a>
                    <span className="small">🏠 {r.listings} imóveis · {[r.city, r.country].filter(Boolean).join(", ")}</span>
                    <span className="muted small">
                      {r.lastRunAt ? `Lido em ${new Date(r.lastRunAt).toLocaleString("pt-BR")}: ${r.lastStatus}` : "Ainda não lido"}
                    </span>
                  </div>
                  <button className="btn sm" disabled={!!busy} onClick={() => crawl(r)}>{busy === r.id ? "Lendo…" : "Ler agora"}</button>
                  <button className="btn sm danger" onClick={() => remove(r)}>Remover</button>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      {acc.showAuth && <AuthModal onClose={() => acc.setShowAuth(false)} onDone={(u) => { acc.setUser(u); acc.setShowAuth(false); }} />}
    </div>
  );
}


type Ticket = { ticket: string; name: string; email: string; topic: string; message: string; createdAt: string };

/** Mensagens enviadas pela página Support (responda por e-mail e depois marque como respondida). */
function SupportInbox() {
  const [items, setItems] = useState<Ticket[] | null>(null);
  const load = useCallback(async () => {
    const d = await fetch("/api/admin/support", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    setItems(d.messages ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function done(t: string) {
    await fetch(`/api/admin/support?ticket=${encodeURIComponent(t)}`, { method: "DELETE" });
    load();
  }
  if (!items) return null;
  return (
    <section className="pform" style={{ marginBottom: 20 }}>
      <h2>📩 Suporte {items.length > 0 && <span className="muted small">({items.length} mensagem{items.length === 1 ? "" : "s"})</span>}</h2>
      {items.length === 0 ? (
        <p className="muted small">Nenhuma mensagem nova.</p>
      ) : (
        items.map((m) => (
          <div key={m.ticket} style={{ borderTop: "1px solid var(--stroke)", padding: "10px 0" }}>
            <p className="small"><b>{m.ticket}</b> · {new Date(m.createdAt).toLocaleString("pt-BR")} · {m.topic}</p>
            <p className="small">{m.name ? `${m.name} · ` : ""}<a href={`mailto:${m.email}?subject=${encodeURIComponent(`Search to Sold support ${m.ticket}`)}`}>{m.email}</a></p>
            <p style={{ whiteSpace: "pre-wrap" }}>{m.message}</p>
            <button className="btn sm" onClick={() => done(m.ticket)}>Respondida ✓</button>
          </div>
        ))
      )}
    </section>
  );
}
