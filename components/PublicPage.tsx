"use client";

import { useEffect } from "react";
import SiteShell from "./SiteShell";
import { track } from "@/lib/track";

/** Top bar and footer around a page made on the server. */
export default function PublicPage({ children, lang }: { children: React.ReactNode; lang?: string }) {
  useEffect(() => track("city"), []);
  return <SiteShell>{() => <main className="landing" lang={lang}>{children}</main>}</SiteShell>;
}
