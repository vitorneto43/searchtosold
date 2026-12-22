import Link from "next/link";
import PublicPage from "./PublicPage";
import { allCities, cityPath, langOf, ld, LOCALE, money, site, statsOf, TEXT, typesOf, type City } from "@/lib/city-pages";

const SHOW = 60;

/** The page of a city (or of one type in it): what is for sale, with the prices of the real listings. */
export default async function CityView({ city, type }: { city: City; type?: string }) {
  const l = langOf(city.countryKey), t = TEXT[l];
  const items = type ? city.items.filter((i) => i.type === type) : city.items;
  const s = statsOf(items), what = type ? t.types[type] : t.all, title = t.h(what, city.name);
  const country = t.country[city.country] ?? city.country;
  const others = (await allCities()).filter((c) => c.countryKey === city.countryKey && c.key !== city.key).slice(0, 16);
  const num = (n: number) => n.toLocaleString(LOCALE[l]);
  const crumbs = [{ name: "Search to Sold", path: "/" }, { name: t.all, path: "/properties" }, { name: city.name, path: cityPath(city) }, ...(type ? [{ name: what, path: cityPath(city, type) }] : [])];
  return (
    <PublicPage lang={LOCALE[l]}>
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: site(c.path) })) })} />
      <p className="muted small"><Link href="/properties">{t.all}</Link> › {country}{type && <> › <Link href={cityPath(city)}>{city.name}</Link></>}</p>
      <h1>{title}</h1>
      <p className="muted">{t.desc(items.length, what, city.name, money(s.min, s.currency, l), money(s.median, s.currency, l))}</p>
      <section className="stats l-stats">
        <div className="stat"><div className="v">{num(items.length)}</div><div className="muted small">{t.n}</div></div>
        <div className="stat"><div className="v">{money(s.median, s.currency, l)}</div><div className="muted small">{t.med}</div></div>
        <div className="stat"><div className="v small-v">{money(s.min, s.currency, l)} – {money(s.max, s.currency, l)}</div><div className="muted small">{t.range}</div></div>
        {s.perM2 && <div className="stat"><div className="v">{money(s.perM2, s.currency, l)}</div><div className="muted small">{t.m2}</div></div>}
      </section>
      <p className="muted small">{t.note}</p>
      {typesOf(city).length > 0 && (
        <nav className="chips" aria-label={t.filter}>
          {typesOf(city).map((x) => <Link key={x.type} className="chip" href={x.type === type ? cityPath(city) : cityPath(city, x.type)} aria-current={x.type === type ? "page" : undefined}>{t.types[x.type]} ({num(x.n)})</Link>)}
        </nav>
      )}
      <p className="notice">🎁 {t.free}</p>
      <div className="grid">
        {items.slice(0, SHOW).map((i, k) => {
          const name = t.one[i.type] ?? t.one.other;
          return (
            <Link key={i.id} className="prop" href={`/property/${i.id}`} rel="nofollow">
              <div className="prop-img"><img src={i.photo} alt={`${name} · ${city.name}`} loading={k < 4 ? "eager" : "lazy"} /></div>
              <div className="prop-body">
                <div className="prop-price">{money(i.price, i.currency, l)}</div>
                <h3>{[name, i.bedrooms ? t.beds(i.bedrooms) : "", i.area ? `${num(Math.round(i.area))} m²` : ""].filter(Boolean).join(" · ")}</h3>
                <p className="muted small">📍 {city.name}, {country}</p>
              </div>
            </Link>
          );
        })}
      </div>
      <p style={{ marginTop: 24 }}><Link className="btn primary" href={`/search?q=${encodeURIComponent(`${type ?? ""} ${city.name}, ${city.country}`.trim())}`} rel="nofollow">🌎 {t.search}</Link></p>
      {others.length > 0 && (
        <section className="l-block">
          <h2>{t.others}: {country}</h2>
          <nav className="chips">{others.map((c) => <Link key={c.key} className="chip" href={cityPath(c)}>{c.name} ({num(c.items.length)})</Link>)}</nav>
        </section>
      )}
    </PublicPage>
  );
}

export function cityMeta(city: City, type?: string) {
  const l = langOf(city.countryKey), t = TEXT[l];
  const items = type ? city.items.filter((i) => i.type === type) : city.items, s = statsOf(items);
  const what = type ? t.types[type] : t.all, title = `${t.h(what, city.name)} (${items.length}) • Search to Sold`;
  const description = t.desc(items.length, what, city.name, money(s.min, s.currency, l), money(s.median, s.currency, l));
  const url = site(cityPath(city, type));
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: "website" as const } };
}
