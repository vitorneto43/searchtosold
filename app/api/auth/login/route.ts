import bcrypt from "bcryptjs";
import { getUserByEmail, toPublic, touchUser } from "@/lib/users";
import { authConfigured, startSession } from "@/lib/session";

export async function POST(req: Request) {
  if (!authConfigured()) {
    console.error("AUTH_SECRET is missing or shorter than 16 characters");
    return Response.json({ error: "Log in is not available yet (server setting missing: AUTH_SECRET)." }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const user = email ? await getUserByEmail(email) : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return Response.json({ error: "Wrong e-mail or password." }, { status: 401 });
  }
  await startSession(user.id);
  await touchUser(user, true);
  return Response.json({ user: await toPublic(user) });
}
