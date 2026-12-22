import type { PropertyWithAgency } from "./properties";
import type { Agency, User } from "./users";
import { isAdminEmail } from "./users";

/** Phone, WhatsApp, e-mail, address, websites and the original listing are for Pro members (and admins). */
export function canSeeContacts(user: User | null): boolean {
  return !!user && (user.plan === "pro" || isAdminEmail(user.email));
}

const PHONE = /(\+?\d[\d\s().-]{7,}\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const LINK = /\b(https?:\/\/|www\.)\S+/gi;

/** Takes phone numbers, e-mails and links out of free text (descriptions often carry them). */
function scrub(text: string): string {
  return text.replace(EMAIL, "[e-mail with Pro]").replace(LINK, "[link with Pro]").replace(PHONE, (m) => (m.replace(/\D/g, "").length >= 8 ? "[phone with Pro]" : m));
}

export function lockAgency(a: Agency): Agency {
  return { id: a.id, name: a.name, city: a.city, country: a.country, website: "" };
}

/** Is there any way to reach whoever is selling? */
export const contactOf = (p: PropertyWithAgency): boolean =>
  !!(p.contact?.phone || p.contact?.whatsapp || p.contact?.email || p.agency.phone || p.agency.whatsapp || p.agency.email || p.url);

/** What a visitor or free account receives: no way to reach the seller, and the map point only roughly (about 1 km). */
export function lockProperty<T extends PropertyWithAgency>(p: T): T & { contactsLocked: true } {
  const hasContact = contactOf(p);
  return {
    ...p,
    address: "",
    description: scrub(p.description ?? ""),
    title: scrub(p.title ?? ""),
    lat: Math.round(p.lat * 100) / 100,
    lng: Math.round(p.lng * 100) / 100,
    url: undefined,
    contact: undefined,
    agency: lockAgency(p.agency),
    contactsLocked: true,
    hasContact,
  };
}

export function gate<T extends PropertyWithAgency>(user: User | null, list: T[]): T[] {
  return canSeeContacts(user) ? list : list.map((p) => (user?.freeContact === p.id ? p : lockProperty(p)));
}
