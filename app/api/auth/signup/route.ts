import bcrypt from "bcryptjs";
import { createUser, toPublic } from "@/lib/users";
import { startSession } from "@/lib/session";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const name = String(body.name ?? "").trim().slice(0, 80);
  const password = String(body.password ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid e-mail." }, { status: 400 });
  }
  if (password.length < 8) {
    return Response.json({ error: "The password needs at least 8 characters." }, { status: 400 });
  }
  const user = await createUser(email, name, await bcrypt.hash(password, 10));
  if (!user) return Response.json({ error: "This e-mail is already registered. Log in instead." }, { status: 409 });
  await startSession(user.id);
  return Response.json({ user: await toPublic(user) });
}
