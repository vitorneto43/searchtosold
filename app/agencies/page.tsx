"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteShell from "@/components/SiteShell";
import { useT } from "@/lib/i18n";

/** The page for real-estate agencies: listing on Search to Sold is free. */
export default function Agencies() {
  const { t, lang } = useT();
  const [show, setShow] = useState(false);
  const [agencies, setAgencies] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/public-stats").then((r) => r.json()).then((d) => setAgencies(d.agencies ?? null)).catch(() => {});
  }, []);
  return (
    <SiteShell authRole="agency" showAuth={show} setShowAuth={setShow}>
      {(user) => {
        const cta =
          user?.role === "agency" ? (
            <Link className="btn primary big" href="/dashboard">{t("a_go")}</Link>
          ) : (
            <button className="btn primary big" onClick={() => setShow(true)}>{t("a_btn")}</button>
          );
        return (
          <main className="landing">
            <section className="l-hero">
              <p className="l-live"><span className="dot" />🏢 {t("a_b1t")}</p>
              <h1>{t("a_h1")}</h1>
              <p className="l-sub">{t("a_sub")}</p>
              <div className="l-ctas">{cta}</div>
            </section>

            <section className="l-block how">
              <div className="how-grid">
                <div><span>💸</span><b>{t("a_b1t")}</b><p className="muted small">{t("a_b1")}</p></div>
                <div><span>🏢</span><b>{t("a_b2t")}</b><p className="muted small">{t("a_b2")}</p></div>
                <div><span>🌍</span><b>{t("a_b3t")}</b><p className="muted small">{t("a_b3")}</p></div>
                <div><span>📲</span><b>{t("a_b4t")}</b><p className="muted small">{t("a_b4")}</p></div>
              </div>
            </section>

            <section className="l-block">
              <h2>{t("a_stepsTitle")}</h2>
              <ol className="l-steps">
                <li>{t("a_s1")}</li>
                <li>{t("a_s2")}</li>
                <li>{t("a_s3")}</li>
              </ol>
              {agencies ? <p className="notice">{t("a_robot", { a: agencies.toLocaleString(lang) })}</p> : null}
            </section>

            <section className="l-final">{cta}</section>
          </main>
        );
      }}
    </SiteShell>
  );
}
