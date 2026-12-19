"use client";

import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import Nav from "@/components/Nav";
import { useAccount } from "@/components/useAccount";
import { CURRENCIES } from "@/lib/property-constants";
import type { Source } from "@/lib/sources";

type Row = Source & { clicks: number };
const EMPTY = { name: "", startUrl: "", city: "", country: "", currency: "", include: "", affiliate: "", maxPages: "300" };

export default function Admin() {
  const acc = useAccount();
  const { user } = acc;
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/sources", { cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    setRows(d.sources ?? []);
  }, []);

  useEffect(() => {
    if (user?.admin) load();
  }, [user, load]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setMsg("");
    const res = await fetch(editing ? `/api/admin/sources/${editing}` : "/api/admin/sources", {
      method: editing ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, maxPages: Number(form.maxPages) }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setMsg(d.error ?? "Não foi possível salvar.");
    setForm(EMPTY);
    setEditing(null);
    setMsg(editing ? "Site atualizado." : "Site adicionado. Clique em “Testar agora” para buscar os primeiros imóveis.");
    load();
  }

  function edit(r: Row) {
    setEditing(r.id);
    setForm({
      name: r.name, startUrl: r.startUrl, city: r.city, country: r.country, currency: r.currency,
      include: r.include, affiliate: r.affiliate, maxPages: String(r.maxPages),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggle(r: Row) {
    await fetch(`/api/admin/sources/${r.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...r, enabled: !r.enabled }),
    });
    load();
  }

  async function remove(r: Row) {
    if (!confirm(`Remover "${r.name}" e todos os ${r.listings} imóveis dele?`)) return;
    await fetch(`/api/admin/sources/${r.id}`, { method: "DELETE" });
    load();
  }

  async function crawl(r: Row) {
    setBusy(r.id);
    setMsg(`Lendo ${r.name}… (até 1 minuto)`);
    const res = await fetch(`/api/admin/sources/${r.id}/crawl`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setBusy("");
    setMsg(res.ok ? `${r.name}: ${d.result?.status}` : d.error ?? "O teste falhou.");
    load();
  }

  return (
    <div className="page">
      <Nav user={user} checked={acc.checked} onLogin={() => acc.setShowAuth(true)} onLogout={acc.logout} onUpgrade={acc.upgrade} onManage={acc.manage} />
      <main className="dash">
        {acc.checked && !user?.admin && (
          <div className="empty">
            <h1>Área restrita</h1>
            <p className="muted">Entre com um e-mail que esteja em ADMIN_EMAILS na Vercel.</p>
            {!user && <button className="btn primary" onClick={() => acc.setShowAuth(true)}>Entrar</button>}
          </div>
        )}

        {user?.admin && (
          <>
            <div className="dash-head">
              <div>
                <h1>Sites de imobiliárias</h1>
                <p className="muted">
                  O robô lê esses sites todo dia (GitHub Actions) e traz os imóveis com foto, preço e localização. Ele respeita o robots.txt de cada site.
                </p>
              </div>
            </div>

            <form className="pform" onSubmit={save}>
              <h2>{editing ? "Editar site" : "Adicionar site"}</h2>
              <div className="row2">
                <div>
                  <label>Nome da imobiliária*</label>
                  <input value={form.name} onChange={set("name")} placeholder="Ex.: Imobiliária Exemplo" required />
                </div>
                <div>
                  <label>Endereço do site*</label>
                  <input value={form.startUrl} onChange={set("startUrl")} placeholder="https://www.imobiliaria.com.br/imoveis" required />
                </div>
              </div>
              <div className="row3">
                <div>
                  <label>Cidade padrão</label>
                  <input value={form.city} onChange={set("city")} placeholder="Se o anúncio não disser" />
                </div>
                <div>
                  <label>País padrão</label>
                  <input value={form.country} onChange={set("country")} placeholder="Ex.: Brazil" />
                </div>
                <div>
                  <label>Moeda padrão</label>
                  <select value={form.currency} onChange={set("currency")}>
                    <option value="">Do anúncio</option>
                    {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="row2">
                <div>
                  <label>Só links que contêm <span className="muted">(opcional)</span></label>
                  <input value={form.include} onChange={set("include")} placeholder="Ex.: /imovel/" />
                </div>
                <div>
                  <label>Máximo de páginas por dia</label>
                  <input type="number" min={10} max={2000} value={form.maxPages} onChange={set("maxPages")} />
                </div>
              </div>
              <label>Link de afiliado <span className="muted">(opcional)</span></label>
              <input
                value={form.affiliate}
                onChange={set("affiliate")}
                placeholder="https://parceiro.com/track?id=123&u={url}   ou   {url}?ref=searchtosold   ou   ref=searchtosold"
              />
              <p className="muted small">
                {"{url}"} é trocado pelo link do anúncio. Cada clique em “View listing” passa por esse link e é contado aqui.
              </p>
              <div className="actions">
                <button className="btn primary" disabled={busy === "save"}>{editing ? "Salvar" : "Adicionar"}</button>
                {editing && <button type="button" className="btn" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancelar</button>}
              </div>
            </form>

            {msg && <p className="notice">{msg}</p>}

            <div className="dash-list">
              {rows.length === 0 && <p className="muted">Nenhum site ainda. Adicione o primeiro acima.</p>}
              {rows.map((r) => (
                <div key={r.id} className="dash-item">
                  <div className="dash-info">
                    <b>{r.name} {!r.enabled && <span className="muted small">(pausado)</span>}</b>
                    <a className="muted small" href={r.startUrl} target="_blank" rel="noopener noreferrer">{r.startUrl}</a>
                    <span className="small">
                      🏠 {r.listings} imóveis · 🔗 {r.clicks} cliques{r.affiliate ? " · afiliado ✓" : ""}
                    </span>
                    {r.lastRunAt && (
                      <span className="muted small">
                        Última leitura {new Date(r.lastRunAt).toLocaleString("pt-BR")}: {r.lastStatus}
                      </span>
                    )}
                  </div>
                  <button className="btn sm" disabled={!!busy} onClick={() => crawl(r)}>{busy === r.id ? "Lendo…" : "Testar agora"}</button>
                  <button className="btn sm" onClick={() => edit(r)}>Editar</button>
                  <button className="btn sm" onClick={() => toggle(r)}>{r.enabled ? "Pausar" : "Ativar"}</button>
                  <button className="btn sm danger" onClick={() => remove(r)}>Remover</button>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      {acc.showAuth && (
        <AuthModal
          onClose={() => acc.setShowAuth(false)}
          onDone={(u) => { acc.setUser(u); acc.setShowAuth(false); }}
        />
      )}
    </div>
  );
}
