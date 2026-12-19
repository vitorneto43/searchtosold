// Shared with the browser (no server imports here).
export const PROPERTY_TYPES = ["apartment", "house", "land", "commercial", "farm", "other"] as const;
export const CURRENCIES = ["USD", "EUR", "GBP", "BRL", "AED", "CAD", "AUD", "CHF", "MXN", "ARS", "CLP", "COP", "UYU", "JPY", "CNY", "INR", "ZAR"];

export const typeLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function formatPrice(price: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString("en-US")}`;
  }
}

/** Photo address: crawled listings go through our image route so the photo always loads. */
export function photo(p: { id: string; url?: string; images: string[] }, i = 0): string {
  return p.url ? `/api/img/${p.id}/${i}` : p.images[i];
}
