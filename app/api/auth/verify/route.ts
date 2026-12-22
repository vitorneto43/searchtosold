import { currentUser } from "@/lib/session";
import { checkCode, sendCode } from "@/lib/free-contact";

/** Confirms the e-mail with the 6-digit code, or sends a new one ({ resend: true }). */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ code: "login" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body.resend) {
    const r = await sendCode(user, String(body.lang ?? ""));
    return Response.json({ code: r }, { status: r === "sent" ? 200 : 429 });
  }
  return (await checkCode(user, String(body.code ?? ""))) ? Response.json({ ok: true }) : Response.json({ code: "bad" }, { status: 400 });
}
