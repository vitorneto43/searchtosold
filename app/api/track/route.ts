import { countStep, STEPS, type Step } from "@/lib/funnel";

const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|python|wget|monitor/i;

export async function POST(req: Request) {
  const { step } = await req.json().catch(() => ({ step: "" }));
  const ua = req.headers.get("user-agent") ?? "";
  if (step !== "contact" && STEPS.includes(step as Step) && ua && !BOTS.test(ua)) await countStep(step as Step).catch(() => undefined);
  return new Response(null, { status: 204 });
}
