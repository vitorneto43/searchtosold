import { currentUser } from "@/lib/session";
import { appOrigin, stripe } from "@/lib/stripe";
import Stripe from "stripe";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  if (!user.stripeCustomerId) return Response.json({ error: "No subscription found." }, { status: 400 });
  try {
    const session = await stripe().billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${appOrigin(req)}/search`,
    });
    return Response.json({ url: session.url });
  } catch (err) {
    console.error("portal failed", err);
    const message = err instanceof Stripe.errors.StripeError ? "Payments are not available right now. Please try again later." : "Could not open the payment page.";
    return Response.json({ error: message }, { status: 502 });
  }
}
