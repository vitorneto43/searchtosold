import bcrypt from "bcryptjs";
import { createUser, toPublic, touchUser, updateUser } from "@/lib/users";
import { LEGAL_UPDATED } from "@/lib/legal";
import { authConfigured, startSession } from "@/lib/session";
import { cleanPhone } from "@/lib/contacts";

export async function POST(req: Request) {
  if (!authConfigured()) {
    console.error("AUTH_SECRET is missing or shorter than 16 characters");
    return Response.json({ error: "Sign-up is not available yet (server setting missing: AUTH_SECRET)." }, { status: 503 });
  }
  try {
    return await signup(req);
  } catch (err) {
    console.error("signup failed", err);
    return Response.json({ error: "Could not create the account. Please try again in a moment." }, { status: 500 });
  }
}

async function signup(req: Request) {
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
  if (body.acceptTerms !== true) {
    return Response.json({ error: "Please accept the Terms of Use and the Privacy Policy to create an account." }, { status: 400 });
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
    agencyPhone: role === "agency" ? (cleanPhone(s("agencyPhone", 40)) ?? "") : "",
  });
  if (!user) return Response.json({ error: "This e-mail is already registered. Log in instead." }, { status: 409 });
  // Proof of consent (LGPD art. 8): when the terms and privacy policy were accepted, and which version.
  await updateUser(user.id, { termsAcceptedAt: new Date().toISOString(), termsVersion: LEGAL_UPDATED });
  await startSession(user.id);
  await touchUser(user, true);
  return Response.json({ user: await toPublic(user) });
}
