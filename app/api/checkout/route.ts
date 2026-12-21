import { currentUser } from "@/lib/session";
import { appOrigin, stripe } from "@/lib/stripe";
import Stripe from "stripe";
import { PRO_MONTHLY_SEARCHES, PRO_PRICE_USD_CENTS } from "@/lib/config";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  if (user.role === "agency") return Response.json({ error: "Agencies do not need a plan." }, { status: 400 });
  if (user.plan === "pro") return Response.json({ error: "You are already on Pro." }, { status: 400 });

  const origin = appOrigin(req);
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      client_reference_id: user.id,
      ...(user.stripeCustomerId ? { customer: user.stripeCustomerId } : { customer_email: user.email }),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: PRO_PRICE_USD_CENTS,
            recurring: { interval: "month" },
            product_data: {
              name: "Search to Sold Pro",
              description: `Up to ${PRO_MONTHLY_SEARCHES} property searches per month, worldwide.`,
            },
          },
        },
      ],
      metadata: { userId: user.id },
      subscription_data: { metadata: { userId: user.id } },
      allow_promotion_codes: true,
      success_url: `${origin}/search?checkout=success`,
      cancel_url: `${origin}/search?checkout=cancelled`,
    });
    return Response.json({ url: session.url });
  } catch (err) {
    console.error("checkout failed", err);
    const message = err instanceof Stripe.errors.StripeError ? "Payments are not available right now. Please try again later." : "Could not open the payment page.";
    return Response.json({ error: message }, { status: 502 });
  }
}
