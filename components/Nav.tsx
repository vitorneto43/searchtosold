"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PublicUser } from "./types";
import LanguagePicker from "./LanguagePicker";
import { useT } from "@/lib/i18n";

export default function Nav({
  user,
  checked,
  onLogin,
  onLogout,
  onUpgrade,
  onManage,
}: {
  user: PublicUser | null;
  checked: boolean;
  onLogin: () => void;
  onLogout: () => void;
  onUpgrade: () => void;
  onManage: () => void;
}) {
  const { t } = useT();
  const path = usePathname();
  return (
    <header className="nav">
      <Link href="/" className="brand">
        <span className="logo">🌎</span> Search to Sold
      </Link>
      <div className="nav-right">
        <LanguagePicker />
        {path !== "/search" && <Link className="btn sm hide-sm" href="/search">🌍 {t("searchBtn")}</Link>}
        {checked && user?.admin && (
          <>
            <Link className="btn sm" href="/admin">Admin</Link>
            <button className="linkish small" onClick={onLogout}>{t("logout")}</button>
          </>
        )}
        {checked && user?.role === "agency" && (
          <>
            <span className="plan agency">{t("agencyBadge")}</span>
            <Link className="btn primary sm" href="/dashboard">{t("myProperties")}</Link>
            <button className="linkish small" onClick={onLogout}>{t("logout")}</button>
          </>
        )}
        {checked && user && user.role !== "agency" && !user.admin && (
          <>
            <span className={`plan ${user.plan}`}>{user.plan === "pro" ? "PRO" : "FREE"}</span>
            <span className="muted small hide-sm">
              {user.plan === "pro" ? t("proLeft", { n: user.proSearchesLeftThisMonth ?? 0 }) : t("freeLeft", { n: user.freeSearchesLeft })}
            </span>
            {user.plan === "pro" ? (
              <button className="btn sm" onClick={onManage}>{t("managePlan")}</button>
            ) : (
              <button className="btn primary sm" onClick={onUpgrade}>{t("upgrade")}</button>
            )}
            <button className="linkish small" onClick={onLogout}>{t("logout")}</button>
          </>
        )}
        {checked && !user && (
          <button className="btn primary sm" onClick={onLogin}>{t("login")}</button>
        )}
      </div>
    </header>
  );
}
