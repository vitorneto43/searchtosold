import bcrypt from "bcryptjs";
import { currentUser, endSession } from "@/lib/session";
import { deleteUser } from "@/lib/users";
import { deleteAllOf } from "@/lib/properties";
import { stripe } from "@/lib/stripe";

/** Deletes the logged-in account for good: cancels the Pro plan, removes listings and erases the account. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (!(await bcrypt.compare(String(body.password ?? ""), user.passwordHash))) {
    return Response.json({ error: "Wrong password." }, { status: 403 });
  }
  if (user.stripeSubscriptionId) {
    try {
      await stripe().subscriptions.cancel(user.stripeSubscriptionId);
    } catch (err) {
      console.error("could not cancel subscription", err);
      return Response.json({ error: "We could not cancel your Pro plan automatically. Cancel it in \"Manage plan\" first, or contact Support." }, { status: 502 });
    }
  }
  if (user.role === "agency") await deleteAllOf(user.id);
  await deleteUser(user);
  await endSession();
  return Response.json({ ok: true });
}
