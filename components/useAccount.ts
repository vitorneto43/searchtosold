"use client";

import { useCallback, useEffect, useState } from "react";
import type { PublicUser } from "./types";

export function useAccount() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [accountError, setAccountError] = useState("");

  const refresh = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    const data = await res.json().catch(() => ({ user: null }));
    setUser(data.user);
    setChecked(true);
    return data.user as PublicUser | null;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function goTo(path: "/api/checkout" | "/api/portal") {
    const res = await fetch(path, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.url) window.location.href = data.url;
    else setAccountError(data.error ?? "Could not open the payment page.");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    window.location.href = "/";
  }

  return {
    user, setUser, checked, refresh, showAuth, setShowAuth, accountError, setAccountError,
    upgrade: () => goTo("/api/checkout"),
    manage: () => goTo("/api/portal"),
    logout,
  };
}
