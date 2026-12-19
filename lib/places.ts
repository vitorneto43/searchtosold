/**
 * Understands the place someone typed: country names in English, Portuguese or Spanish, small typos ("Span"),
 * and city names as Portuguese speakers write them ("Madri", "Nova York").
 */
const COUNTRIES: Record<string, string> = {
  brazil: "Brazil", brasil: "Brazil", portugal: "Portugal", spain: "Spain", espanha: "Spain", espana: "Spain",
  france: "France", franca: "France", francia: "France", italy: "Italy", italia: "Italy", germany: "Germany", alemanha: "Germany", alemania: "Germany",
  "united states": "United States", usa: "United States", eua: "United States", "estados unidos": "United States",
  "united kingdom": "United Kingdom", uk: "United Kingdom", england: "United Kingdom", inglaterra: "United Kingdom", "reino unido": "United Kingdom",
  argentina: "Argentina", uruguay: "Uruguay", uruguai: "Uruguay", paraguay: "Paraguay", paraguai: "Paraguay", chile: "Chile",
  mexico: "Mexico", colombia: "Colombia", peru: "Peru", bolivia: "Bolivia", ecuador: "Ecuador", equador: "Ecuador", venezuela: "Venezuela",
  canada: "Canada", australia: "Australia", netherlands: "Netherlands", holanda: "Netherlands", ireland: "Ireland", irlanda: "Ireland",
  switzerland: "Switzerland", suica: "Switzerland", suiza: "Switzerland", belgium: "Belgium", belgica: "Belgium", austria: "Austria",
  greece: "Greece", grecia: "Greece", "united arab emirates": "United Arab Emirates", emirados: "United Arab Emirates", dubai: "United Arab Emirates",
  japan: "Japan", japao: "Japan", china: "China", india: "India", "south africa": "South Africa", "africa do sul": "South Africa",
  "costa rica": "Costa Rica", panama: "Panama", "dominican republic": "Dominican Republic", "republica dominicana": "Dominican Republic",
  poland: "Poland", polonia: "Poland", sweden: "Sweden", suecia: "Sweden", norway: "Norway", noruega: "Norway", denmark: "Denmark", dinamarca: "Denmark",
  turkey: "Turkey", turquia: "Turkey", morocco: "Morocco", marrocos: "Morocco", "cape verde": "Cape Verde", "cabo verde": "Cape Verde", angola: "Angola", mocambique: "Mozambique",
};

const CITIES: Record<string, string> = {
  madri: "Madrid", "nova york": "New York", "nova iorque": "New York", londres: "London", sevilha: "Sevilla", milao: "Milano",
  florenca: "Firenze", veneza: "Venezia", napoles: "Napoli", turim: "Torino", munique: "München", colonia: "Köln", berlim: "Berlin",
  genebra: "Genève", zurique: "Zürich", bruxelas: "Bruxelles", amsterda: "Amsterdam", viena: "Wien", praga: "Praha", varsovia: "Warszawa",
  atenas: "Athina", copenhague: "København", estocolmo: "Stockholm", helsinque: "Helsinki", dublim: "Dublin", edimburgo: "Edinburgh",
  istambul: "İstanbul", "cidade do mexico": "Ciudad de México", "cidade do cabo": "Cape Town", montevideu: "Montevideo", assuncao: "Asunción",
  filadelfia: "Philadelphia", "nova orleans": "New Orleans", "sao francisco": "San Francisco", toquio: "Tokyo", pequim: "Beijing",
  marselha: "Marseille", lyon: "Lyon", nice: "Nice", "porto": "Porto", corunha: "A Coruña", saragoca: "Zaragoza", "las palmas": "Las Palmas",
};

export const fold = (s = "") => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function lev(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/** "Span" -> "Spain", "Brasil" -> "Brazil"; null when the words are not a country. */
export function countryOf(words: string): string | null {
  const w = fold(words);
  if (!w) return null;
  if (COUNTRIES[w]) return COUNTRIES[w];
  if (w.length < 4) return null;
  let best: [string, number] | null = null;
  for (const k of Object.keys(COUNTRIES)) {
    const dist = lev(w, k);
    if (dist <= (k.length >= 7 ? 2 : 1) && (!best || dist < best[1])) best = [COUNTRIES[k], dist];
  }
  return best?.[0] ?? null;
}

export const cityOf = (words: string) => CITIES[fold(words)] ?? words.trim();

/**
 * Splits what was typed into city and country, fixed: "Madri, Span" -> { city: "Madrid", country: "Spain" }.
 * Words that are not a place (apartment, cheap...) must already be removed.
 */
export function readPlace(typed: string): { city: string; country: string | null; text: string } {
  const parts = typed.split(/[,;]+/).map((p) => p.trim()).filter(Boolean);
  let country: string | null = null;
  if (parts.length > 1) country = countryOf(parts[parts.length - 1]);
  if (country) parts.pop();
  else if (parts.length === 1) {
    // "Madri Spain" without a comma: the last word may be the country.
    const words = parts[0].split(/\s+/);
    for (const n of [2, 1]) {
      if (words.length > n && countryOf(words.slice(-n).join(" "))) {
        country = countryOf(words.slice(-n).join(" "));
        parts[0] = words.slice(0, -n).join(" ");
        break;
      }
    }
    if (!country && countryOf(parts[0])) return { city: "", country: countryOf(parts[0]), text: countryOf(parts[0])! };
  }
  const city = parts.length ? cityOf(parts.join(", ")) : "";
  return { city, country, text: [city, country].filter(Boolean).join(", ") };
}
