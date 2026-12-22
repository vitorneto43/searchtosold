import type { Metadata } from "next";
import Link from "next/link";
import PublicPage from "@/components/PublicPage";
import { allCities, cityPath, site, type City } from "@/lib/city-pages";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Properties for sale by city • Search to Sold",
  description: "Browse apartments, houses and land for sale by country and city, with photos, prices and the median asking price of each place.",
  alternates: { canonical: site("/properties") },
};

export default async function Page() {
  const countries = new Map<string, City[]>();
  for (const c of await allCities()) countries.set(c.country, [...(countries.get(c.country) ?? []), c]);
  return (
    <PublicPage lang="en">
      <h1>Properties for sale by city</h1>
      <p className="muted">Pick a city to see what is for sale, with photos and prices.</p>
      {[...countries].map(([country, list]) => (
        <section className="l-block" key={country}>
          <h2>{country}</h2>
          <nav className="chips">{list.map((c) => <Link key={c.key} className="chip" href={cityPath(c)}>{c.name} ({c.items.length})</Link>)}</nav>
        </section>
      ))}
    </PublicPage>
  );
}
