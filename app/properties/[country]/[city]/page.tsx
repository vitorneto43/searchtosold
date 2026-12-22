import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CityView, { cityMeta } from "@/components/CityView";
import { allCities } from "@/lib/city-pages";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ country: string; city: string }> };
const find = async (p: P["params"]) => {
  const { country, city } = await p;
  return (await allCities()).find((c) => c.countryKey === country && c.key === city);
};

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await find(params);
  return c ? cityMeta(c) : {};
}
export default async function Page({ params }: P) {
  const c = await find(params);
  if (!c) notFound();
  return <CityView city={c} />;
}
