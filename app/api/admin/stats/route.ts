import { requireAdmin } from "@/lib/admin";
import { PRO_PRICE_USD_CENTS } from "@/lib/config";
import { userStats } from "@/lib/users";
import { funnel } from "@/lib/funnel";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const [stats, steps] = await Promise.all([userStats(), funnel(14)]);
  return Response.json({ stats, funnel: steps, proPriceCents: PRO_PRICE_USD_CENTS });
}
