import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getUser, type User } from "./users";

const COOKIE = "sts_session";
const MAX_AGE = 60 * 60 * 24 * 30;

/** True when AUTH_SECRET is set, so logins can be created. */
export const authConfigured = () => (process.env.AUTH_SECRET ?? "").length >= 16;

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is not set (use a long random string).");
  return new TextEncoder().encode(s);
}

export async function startSession(userId: string): Promise<void> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.sub ? await getUser(payload.sub) : null;
  } catch {
    return null;
  }
}
