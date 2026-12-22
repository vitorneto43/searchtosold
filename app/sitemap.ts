import type { MetadataRoute } from "next";
import { allCities, cityPath, site, typesOf } from "@/lib/city-pages";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = ["/", "/search", "/agencies", "/properties", "/support", "/privacy", "/terms"].map((p) => ({ url: site(p) }));
  const cities = await allCities();
  const last = (items: { date: string }[]) => items.reduce((a, i) => (i.date > a ? i.date : a), "");
  return [
    ...fixed,
    ...cities.flatMap((c) => [
      { url: site(cityPath(c)), lastModified: last(c.items) },
      ...typesOf(c).map((t) => ({ url: site(cityPath(c, t.type)), lastModified: last(c.items.filter((i) => i.type === t.type)) })),
    ]),
  ];
}
