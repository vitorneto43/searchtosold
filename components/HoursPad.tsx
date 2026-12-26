"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";

/** The visitor does the math: the page promises nothing, it only multiplies what they typed. */
export default function HoursPad() {
  const { t, lang } = useT();
  const [sites, setSites] = useState("");
  const [mins, setMins] = useState("");
  const num = (v: string, max: number) => Math.min(Number(v.replace(",", ".")) || 0, max);
  const a = num(sites, 500), b = num(mins, 600), hours = Math.round((a * b * 52) / 60);
  const f = (n: number) => n.toLocaleString(lang);
  const field = (label: string, hint: string, value: string, set: (v: string) => void) => (
    <label>{label}<input type="text" inputMode="decimal" maxLength={5} placeholder={hint} value={value} onChange={(e) => set(e.target.value.replace(/[^\d.,]/g, ""))} /></label>
  );
  return (
    <div className="hours">
      <div className="hours-tabs" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < Math.min(12, Math.ceil(a)) ? "on" : ""} />)}</div>
      <div className="hours-in">{field(t("l_cSites"), "8", sites, setSites)}{field(t("l_cMin"), "15", mins, setMins)}</div>
      <div aria-live="polite">
        {hours ? <><p className="hours-out">{t("l_cYear", { h: f(hours) })}</p><p>{t("l_cNote", { a: f(a), b: f(b) })}</p></> : <p className="muted">{t("l_cEmpty")}</p>}
      </div>
    </div>
  );
}
