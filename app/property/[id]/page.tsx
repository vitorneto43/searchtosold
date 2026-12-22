import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import PropertyView from "@/components/PropertyView";
import { lockProperty } from "@/lib/contact-gate";
import { getProperty, withAgency } from "@/lib/properties";
import { formatPrice } from "@/lib/property-constants";
import { allCities, cityPath, site } from "@/lib/city-pages";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const p = /^[\w-]{8,60}$/.test(id) ? await getProperty(id) : null;
  const [full] = p ? await withAgency([p]) : [];
  // Never the contact here: it is opened by the button, which checks the account.
  return full ? { p: lockProperty(full), crawled: !!p?.url } : null;
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const f = await load((await params).id);
  if (!f) return {};
  const { p } = f, title = `${p.title.slice(0, 70)} · ${formatPrice(p.price, p.currency)} • Search to Sold`;
  const description = [p.city, p.country, p.bedrooms && `${p.bedrooms} bd`, p.area && `${p.area} m²`].filter(Boolean).join(" · ");
  return {
    title, description,
    alternates: { canonical: site(`/property/${p.id}`) },
    openGraph: { title, description, url: site(`/property/${p.id}`) },
    // Listings read from an agency's site already have their page there: Google treats copies as spam.
    // Only the ones an agency published here go to Google.
    robots: f.crawled ? { index: false, follow: true } : undefined,
  };
}

export default async function Page({ params }: P) {
  const f = await load((await params).id);
  if (!f) notFound();
  const city = (await allCities()).find((c) => c.items.some((i) => i.id === f.p.id));
  return <PropertyView p={f.p} crawled={f.crawled} city={city ? { name: city.name, path: cityPath(city) } : null} />;
}
