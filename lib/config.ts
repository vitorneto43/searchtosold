function intEnv(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const FREE_SEARCHES = intEnv("FREE_SEARCHES", 3);
export const PRO_PRICE_USD_CENTS = intEnv("PRO_PRICE_USD_CENTS", 500);
export const PRO_MONTHLY_SEARCHES = intEnv("PRO_MONTHLY_SEARCHES", 1000);
export const GUEST_SEARCHES = intEnv("GUEST_SEARCHES", 3);
