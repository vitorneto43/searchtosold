import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CityView, { cityMeta } from "@/components/CityView";
import { allCities, typesOf } from "@/lib/city-pages";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ country: string; city: string; type: string }> };
const find = async (p: P["params"]) => {
  const { country, city, type } = await p;
  const c = (await allCities()).find((x) => x.countryKey === country && x.key === city);
  return c && typesOf(c).some((x) => x.type === type) ? { c, type } : null;
};

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const f = await find(params);
  return f ? cityMeta(f.c, f.type) : {};
}
export default async function Page({ params }: P) {
  const f = await find(params);
  if (!f) notFound();
  return <CityView city={f.c} type={f.type} />;
}
