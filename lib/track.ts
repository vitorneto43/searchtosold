import type { Step } from "./funnel";

const sent = new Set<string>();

/** Counts a step once per visit (this tab). No cookies and no identifier. */
export function track(step: Step): void {
  if (sent.has(step)) return;
  sent.add(step);
  try {
    if (sessionStorage.getItem(`f_${step}`)) return;
    sessionStorage.setItem(`f_${step}`, "1");
  } catch {}
  fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step }), keepalive: true }).catch(() => {});
}
