"use client";

import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import { useAccount } from "@/components/useAccount";
import type { Source } from "@/lib/sources";
import type { UserStats } from "@/lib/users";
import type { FunnelDay, Step } from "@/lib/funnel";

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
    setMsg(ok ? `${city}: ${d.found} imobiliárias com site encontradas, ${d.added} novas. O robô vai ler os sites delas.${d.tip ?? ""}` : d.error);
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

            <UserStatsPanel />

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

/** Quantas contas existem, quem volta ao site e a receita estimada do Pro. */
function UserStatsPanel() {
  const [d, setD] = useState<{ stats: UserStats; proPriceCents: number; funnel?: FunnelDay[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/admin/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => (j.stats ? setD(j) : setErr(j.error ?? "Falhou.")))
      .catch(() => setErr("Falhou."));
  }, []);
  if (err) return <p className="notice">Usuários: {err}</p>;
  if (!d) return <p className="muted small">Contando usuários…</p>;
  const s = d.stats;
  const price = d.proPriceCents / 100;
  const conv = s.total ? (s.pro / s.total) * 100 : 0;
  const max = Math.max(1, ...s.byDay.map((x) => x.count));
  return (
    <section className="pform" style={{ marginBottom: 20 }}>
      <h2>👥 Usuários</h2>
      <div className="stats">
        <div><b>{s.total}</b><span>contas criadas</span></div>
        <div><b>{s.pro}</b><span>assinantes Pro ({conv.toFixed(1)}%)</span></div>
        <div><b>US$ {(s.pro * price).toFixed(2)}</b><span>receita/mês estimada</span></div>
        <div><b>{s.active7d}</b><span>entraram nos últimos 7 dias</span></div>
      </div>
      <p className="small">
        Novas contas: <b>{s.signupsToday}</b> hoje · <b>{s.signups7d}</b> em 7 dias · <b>{s.signups30d}</b> em 30 dias ·
        {" "}{s.agencies} imobiliárias e {s.investors} investidores · {s.active30d} entraram em 30 dias
      </p>
      {d.funnel && <FunnelTable days={d.funnel} />}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 60, marginTop: 8 }} title="Cadastros por dia (30 dias)">
        {s.byDay.map((x) => (
          <div key={x.day} title={`${x.day}: ${x.count}`} style={{ flex: 1, background: "var(--accent, #4f7cff)", opacity: x.count ? 1 : 0.15, height: `${Math.max(4, (x.count / max) * 100)}%`, borderRadius: 2 }} />
        ))}
      </div>
      <p className="muted small">Cadastros por dia nos últimos 30 dias. &quot;Entraram&quot; só conta a partir de hoje ({s.neverSeen} contas ainda não voltaram desde então).</p>
    </section>
  );
}

const STEP_NAMES: [Step, string][] = [
  ["city", "Abriram uma página de cidade"],
  ["home", "Abriram a página inicial"],
  ["globe", "Abriram o globo"],
  ["search", "Fizeram uma busca"],
  ["property", "Abriram um imóvel"],
  ["unlock", "Tocaram em liberar contato"],
  ["signup_open", "Abriram o cadastro"],
  ["signup_done", "Criaram a conta"],
  ["contact", "Viram o contato grátis"],
];

/** Onde os visitantes desistem: do anúncio até a conta. */
function FunnelTable({ days }: { days: FunnelDay[] }) {
  const sum = (s: Step, n: number) => days.slice(0, n).reduce((a, d) => a + d[s], 0);
  return (
    <div style={{ margin: "14px 0" }}>
      <h3>🚦 Do anúncio até a conta</h3>
      <table className="small" style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th align="left">Etapa</th><th align="right">Hoje</th><th align="right">7 dias</th><th align="right">14 dias</th></tr></thead>
        <tbody>
          {STEP_NAMES.map(([s, name]) => (
            <tr key={s} style={{ borderTop: "1px solid var(--stroke)" }}>
              <td style={{ padding: "6px 0" }}>{name}</td>
              {[1, 7, 14].map((n) => <td key={n} align="right">{sum(s, n)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Conta uma vez por visita, sem cookies e sem identificar ninguém. O dia vira às 21h de Recife.</p>
    </div>
  );
}
