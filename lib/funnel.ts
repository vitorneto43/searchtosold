import { redis } from "./redis";

/** Steps from the ad to the account. Only totals per day are kept: nothing about who the visitor is. */
export const STEPS = ["city", "home", "globe", "search", "property", "unlock", "signup_open", "signup_done", "contact"] as const;
export type Step = (typeof STEPS)[number];
export type FunnelDay = { day: string } & Record<Step, number>;

const key = (day: string) => `funnel:${day}`;
const dayOf = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString().slice(0, 10);

export async function countStep(step: Step): Promise<void> {
  const k = key(dayOf());
  await redis().hincrby(k, step, 1);
  await redis().expire(k, 60 * 60 * 24 * 90);
}

export async function funnel(days = 14): Promise<FunnelDay[]> {
  const list = Array.from({ length: days }, (_, i) => dayOf(i * 86_400_000));
  const rows = await Promise.all(list.map((d) => redis().hgetall<Record<string, number>>(key(d))));
  return list.map((day, i) => ({ day, ...Object.fromEntries(STEPS.map((s) => [s, Number(rows[i]?.[s] ?? 0)])) }) as FunnelDay);
}
