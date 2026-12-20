"use client";

import { LANGS, setLang, useT, type Lang } from "@/lib/i18n";

/** Language menu in the top bar. */
export default function LanguagePicker() {
  const { lang, t } = useT();
  return (
    <select className="lang-pick" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("language")} title={t("language")}>
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>🌐 {l.name}</option>
      ))}
    </select>
  );
}
