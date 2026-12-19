import bcrypt from "bcryptjs";
import { createUser, toPublic } from "@/lib/users";
import { startSession } from "@/lib/session";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const s = (k: string, max = 120) => String(body[k] ?? "").trim().slice(0, max);
  const email = s("email").toLowerCase();
  const password = String(body.password ?? "");
  const role = body.role === "agency" ? "agency" : "investor";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid e-mail." }, { status: 400 });
  }
  if (password.length < 8) {
    return Response.json({ error: "The password needs at least 8 characters." }, { status: 400 });
  }
  const website = s("agencyWebsite", 200);
  if (role === "agency" && (!s("agencyName") || !s("agencyCity") || !s("agencyCountry"))) {
    return Response.json({ error: "Enter the agency name, city and country." }, { status: 400 });
  }
  const user = await createUser({
    email,
    name: s("name", 80),
    passwordHash: await bcrypt.hash(password, 10),
    role,
    agencyName: role === "agency" ? s("agencyName") : "",
    agencyCity: role === "agency" ? s("agencyCity", 80) : "",
    agencyCountry: role === "agency" ? s("agencyCountry", 80) : "",
    agencyWebsite: role === "agency" && /^https?:\/\//i.test(website) ? website : "",
  });
  if (!user) return Response.json({ error: "This e-mail is already registered. Log in instead." }, { status: 409 });
  await startSession(user.id);
  return Response.json({ user: await toPublic(user) });
}
