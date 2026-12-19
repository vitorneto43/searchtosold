/** Business contacts of a listing or agency: what the investor uses to do business. */
export interface Contact {
  name?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/%20/g, " ").trim();

/** Keeps a phone number that looks real: 8 to 15 digits, with + when it had one. */
export function cleanPhone(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const s = decode(String(raw)).split(/[;,/]| ou | or /i)[0];
  const digits = s.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15 || /^(\d)\1+$/.test(digits)) return undefined;
  return (s.trim().startsWith("+") ? "+" : "") + digits;
}

export function cleanEmail(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const e = decode(String(raw)).replace(/^mailto:/i, "").split("?")[0].trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)) return undefined;
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(e) || /(example|sentry|wixpress|domain)\./.test(e)) return undefined;
  return e;
}

/** Digits for a wa.me link (country code included when the number had one). */
export function whatsappDigits(raw: string | undefined | null, countryCode = ""): string | undefined {
  const p = cleanPhone(raw);
  if (!p) return undefined;
  const d = p.replace(/\D/g, "");
  if (p.startsWith("+") || d.length > 11 || !countryCode) return d;
  return countryCode + d.replace(/^0+/, "");
}

const COUNTRY_DIAL: Record<string, string> = {
  brazil: "55", brasil: "55", portugal: "351", spain: "34", "united states": "1", "united kingdom": "44", france: "33",
  italy: "39", germany: "49", argentina: "54", uruguay: "598", chile: "56", mexico: "52", colombia: "57", canada: "1",
  "united arab emirates": "971", australia: "61", paraguay: "595", panama: "507", ireland: "353", greece: "30",
};
export const dialCode = (country: string) => COUNTRY_DIAL[country.trim().toLowerCase()] ?? "";

type Json = Record<string, unknown>;
const CONTACT_KEYS = ["offeredBy", "seller", "provider", "broker", "agent", "author", "brand", "publisher", "organizer", "realEstateAgent", "contactPoint"];
const ORG_TYPES = /realestateagent|organization|localbusiness|person|corporation|contactpoint|store|professionalservice/i;

/** Contacts from a page: structured data first, then tel:, mailto: and WhatsApp links. */
export function extractContacts(html: string, nodes: Json[]): Contact {
  const c: Contact = {};
  const readNode = (n: unknown, depth = 0) => {
    if (!n || typeof n !== "object" || depth > 4) return;
    if (Array.isArray(n)) return n.forEach((x) => readNode(x, depth + 1));
    const o = n as Json;
    const types = [o["@type"]].flat().map(String).join(" ");
    if (ORG_TYPES.test(types) || depth > 0) {
      c.phone ??= cleanPhone(String(o.telephone ?? "") || undefined);
      c.email ??= cleanEmail(String(o.email ?? "") || undefined);
      if (!c.name && typeof o.name === "string" && ORG_TYPES.test(types)) c.name = decode(o.name).slice(0, 80);
    }
    for (const k of CONTACT_KEYS) if (o[k]) readNode(o[k], depth + 1);
    if (o.offers) readNode(o.offers, depth + 1);
  };
  nodes.forEach((n) => readNode(n));

  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const href = decode(m[1]);
    if (!c.whatsapp) {
      const wa = href.match(/(?:wa\.me\/|whatsapp\.com\/send\/?\?(?:[^"']*&)?phone=|api\.whatsapp\.com\/send\?(?:[^"']*&)?phone=)\+?(\d{8,15})/i);
      if (wa) c.whatsapp = wa[1];
    }
    if (!c.phone && /^tel:/i.test(href)) c.phone = cleanPhone(href.slice(4));
    if (!c.email && /^mailto:/i.test(href)) c.email = cleanEmail(href);
    if (c.whatsapp && c.phone && c.email) break;
  }
  return Object.fromEntries(Object.entries(c).filter(([, v]) => v)) as Contact;
}

export const hasContact = (c?: Contact | null) => !!c && !!(c.phone || c.whatsapp || c.email);
