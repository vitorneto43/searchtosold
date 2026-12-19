"use client";

import Link from "next/link";
import type { PublicUser } from "./types";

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
  return (
    <header className="nav">
      <Link href="/" className="brand">
        <span className="logo">🌎</span> Search to Sold
      </Link>
      <div className="nav-right">
        {checked && user?.admin && (
          <>
            <Link className="btn sm" href="/admin">Admin</Link>
            <button className="linkish small" onClick={onLogout}>Log out</button>
          </>
        )}
        {checked && user?.role === "agency" && (
          <>
            <span className="plan agency">AGENCY</span>
            <Link className="btn primary sm" href="/dashboard">My properties</Link>
            <button className="linkish small" onClick={onLogout}>Log out</button>
          </>
        )}
        {checked && user && user.role !== "agency" && !user.admin && (
          <>
            <span className={`plan ${user.plan}`}>{user.plan === "pro" ? "PRO" : "FREE"}</span>
            <span className="muted small hide-sm">
              {user.plan === "pro" ? `${user.proSearchesLeftThisMonth} searches left this month` : `${user.freeSearchesLeft} free searches left`}
            </span>
            {user.plan === "pro" ? (
              <button className="btn sm" onClick={onManage}>Manage plan</button>
            ) : (
              <button className="btn primary sm" onClick={onUpgrade}>Upgrade $5/mo</button>
            )}
            <button className="linkish small" onClick={onLogout}>Log out</button>
          </>
        )}
        {checked && !user && (
          <button className="btn primary sm" onClick={onLogin}>Log in / Sign up</button>
        )}
      </div>
    </header>
  );
}
