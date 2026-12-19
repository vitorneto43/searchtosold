import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { linkStripeCustomer, updateUser, userIdForCustomer } from "@/lib/users";

const ACTIVE = new Set<Stripe.Subscription.Status>(["active", "trialing", "past_due"]);

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return new Response("Webhook not configured", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const userId = session.client_reference_id ?? session.metadata?.userId;
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      if (userId && customerId) {
        await linkStripeCustomer(userId, customerId);
        await updateUser(userId, { plan: "pro", stripeSubscriptionId: subscriptionId });
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
      const userId = (await userIdForCustomer(customerId)) ?? sub.metadata?.userId;
      if (userId) {
        const active = event.type === "customer.subscription.updated" && ACTIVE.has(sub.status);
        await updateUser(userId, { plan: active ? "pro" : "free", stripeSubscriptionId: sub.id });
      }
      break;
    }
  }
  return Response.json({ received: true });
}
