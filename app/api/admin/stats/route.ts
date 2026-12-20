import { requireAdmin } from "@/lib/admin";
import { PRO_PRICE_USD_CENTS } from "@/lib/config";
import { userStats } from "@/lib/users";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const stats = await userStats();
  return Response.json({ stats, proPriceCents: PRO_PRICE_USD_CENTS });
}
