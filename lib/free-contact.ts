import { createHash, randomInt } from "crypto";
import { redis } from "./redis";
import { mailConfigured, sendMail } from "./mail";
import { updateUser, type User } from "./users";
import { networkCode } from "./guest";

// One seller contact is free per account. With e-mail configured, the address must be confirmed with a code first.
// Without it, a limit per network and per day holds back people who create many accounts.
const NETWORK_DAILY = 3;
const TOTAL_DAILY = 100;
const YEAR = 60 * 60 * 24 * 365;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** "Ana.Silva+x@gmail.com" and "anasilva@gmail.com" are the same inbox. */
export function inbox(email: string): string {
  const [name, host = ""] = email.trim().toLowerCase().split("@");
  const base = name.split("+")[0];
  return /^(gmail|googlemail)\.com$/.test(host) ? `${base.replace(/\./g, "")}@gmail.com` : `${base}@${host}`;
}
const usedKey = (email: string) => `freecontact:${sha(inbox(email)).slice(0, 32)}`;

async function under(key: string, max: number, seconds: number): Promise<boolean> {
  const n = await redis().incr(key);
  if (n === 1) await redis().expire(key, seconds);
  return n <= max;
}

/** Sends a 6-digit code. "sent" also covers a code sent moments ago; "off" = no e-mail service, so no code can be asked. */
export async function sendCode(user: User, lang: string): Promise<"sent" | "wait" | "off"> {
  if (!mailConfigured()) return "off";
  if (!(await under(`verify:n:${user.id}`, 5, 3600))) return "wait";
  const code = String(randomInt(100_000, 1_000_000));
  const pt = lang === "pt";
  const ok = await sendMail(
    user.email,
    pt ? `${code} é o seu código do Search to Sold` : `${code} is your Search to Sold code`,
    `<p>${pt ? "Digite este código no site para ver o contato do vendedor grátis:" : "Type this code on the site to see the seller's contact for free:"}</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${code}</p><p>${pt ? "Vale por 30 minutos. Se não foi você, ignore este e-mail." : "Valid for 30 minutes. If this was not you, ignore this e-mail."}</p>`,
  );
  if (!ok) return "off";
  await redis().set(`verify:c:${user.id}`, sha(user.id + code), { ex: 1800 });
  await redis().del(`verify:t:${user.id}`);
  return "sent";
}

export async function checkCode(user: User, code: string): Promise<boolean> {
  if (!(await under(`verify:t:${user.id}`, 5, 1800))) return false;
  const want = await redis().get<string>(`verify:c:${user.id}`);
  if (!want || want !== sha(user.id + code.replace(/\D/g, ""))) return false;
  await updateUser(user.id, { emailVerifiedAt: new Date().toISOString() });
  await redis().del(`verify:c:${user.id}`);
  return true;
}

export type Claim = "ok" | "used" | "verify" | "wait" | "limit";

/** Spends the account's free contact on this property. */
export async function claimFreeContact(user: User, propertyId: string, req: Request, lang: string): Promise<Claim> {
  if (user.freeContact) return user.freeContact === propertyId ? "ok" : "used";
  if (await redis().exists(usedKey(user.email))) return "used";
  if (!user.emailVerifiedAt) {
    const pending = mailConfigured() && (await redis().exists(`verify:c:${user.id}`));
    const mail = pending ? "sent" : await sendCode(user, lang);
    if (mail === "sent") return "verify";
    if (mail === "wait") return "wait";
    const day = new Date().toISOString().slice(0, 10);
    if (!(await under(`freecontact:net:${networkCode(req)}:${day}`, NETWORK_DAILY, 60 * 60 * 26))) return "limit";
    if (!(await under(`freecontact:day:${day}`, TOTAL_DAILY, 60 * 60 * 26))) return "limit";
  }
  // Two requests at once: only the first one gets it.
  if (!(await redis().set(usedKey(user.email), 1, { nx: true, ex: YEAR }))) return "used";
  await updateUser(user.id, { freeContact: propertyId });
  return "ok";
}
