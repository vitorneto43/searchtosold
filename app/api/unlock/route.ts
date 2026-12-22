import { currentUser } from "@/lib/session";
import { canSeeContacts, contactOf } from "@/lib/contact-gate";
import { getProperty, withAgency } from "@/lib/properties";
import { claimFreeContact } from "@/lib/free-contact";
import { countStep } from "@/lib/funnel";

/** Shows one seller's contact: Pro members always, free accounts once. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ code: "login" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const property = await getProperty(String(body.id ?? "").slice(0, 60));
  const [full] = property ? await withAgency([property]) : [];
  if (!full) return Response.json({ code: "gone" }, { status: 404 });
  if (!canSeeContacts(user)) {
    if (user.role === "agency") return Response.json({ code: "used" }, { status: 402 });
    if (!contactOf(full)) return Response.json({ code: "gone" }, { status: 404 }); // never spend the free one on nothing
    const claim = await claimFreeContact(user, full.id, req, String(body.lang ?? ""));
    if (claim !== "ok") return Response.json({ code: claim, email: user.email }, { status: claim === "verify" ? 403 : claim === "used" ? 402 : 429 });
    if (!user.freeContact) await countStep("contact").catch(() => undefined);
  }
  return Response.json({ property: full });
}
