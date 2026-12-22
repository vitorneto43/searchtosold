"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";

export default function Footer() {
  const { t } = useT();
  return (
    <footer className="footer muted small">
      <nav className="footer-links">
        <Link href="/properties">{t("byCity")}</Link>
        <Link href="/privacy">{t("privacy")}</Link>
        <Link href="/terms">{t("terms")}</Link>
        <Link href="/support">{t("support")}</Link>
        <Link href="/account">{t("yourData")}</Link>
      </nav>
      <p>
        © {new Date().getFullYear()} Search to Sold · {t("builtBy")}{" "}
        <a href="https://www.veigasoftwares.com.br" target="_blank" rel="noopener">Veiga Softwares</a>
        {" "}· LGPD &amp; GDPR compliant
      </p>
    </footer>
  );
}
