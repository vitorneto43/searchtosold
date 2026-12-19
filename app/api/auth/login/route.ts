import bcrypt from "bcryptjs";
import { getUserByEmail, toPublic } from "@/lib/users";
import { startSession } from "@/lib/session";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const user = email ? await getUserByEmail(email) : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return Response.json({ error: "Wrong e-mail or password." }, { status: 401 });
  }
  await startSession(user.id);
  return Response.json({ user: await toPublic(user) });
}
