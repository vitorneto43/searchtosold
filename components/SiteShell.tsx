"use client";

import AuthModal from "./AuthModal";
import Footer from "./Footer";
import Nav from "./Nav";
import { useAccount } from "./useAccount";
import type { PublicUser } from "./types";

/** Top bar, footer and the sign-up window, for the pages outside the search (home and agencies). */
export default function SiteShell({
  children,
  authRole = "investor",
  showAuth,
  setShowAuth,
  goPro = false,
}: {
  children: (user: PublicUser | null) => React.ReactNode;
  authRole?: "investor" | "agency";
  showAuth?: boolean;
  setShowAuth?: (v: boolean) => void;
  /** The visitor asked for a seller's contact: open the payment page right after the account is created. */
  goPro?: boolean;
}) {
  const acc = useAccount();
  const open = showAuth ?? acc.showAuth;
  const setOpen = setShowAuth ?? acc.setShowAuth;
  return (
    <div className="app">
      <Nav user={acc.user} checked={acc.checked} onLogin={() => setOpen(true)} onLogout={acc.logout} onUpgrade={acc.upgrade} onManage={acc.manage} />
      {children(acc.user)}
      <Footer />
      {open && (
        <AuthModal
          initialRole={authRole}
          onClose={() => setOpen(false)}
          onDone={(u) => {
            acc.setUser(u);
            setOpen(false);
            if (goPro && u.role !== "agency" && u.plan !== "pro") { acc.upgrade(); return; }
            window.location.href = u.role === "agency" ? "/dashboard" : "/search";
          }}
        />
      )}
    </div>
  );
}
