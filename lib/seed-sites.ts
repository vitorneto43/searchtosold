/**
 * Agency websites the robot starts with, for places where the free map (OpenStreetMap) has no agency websites.
 * The robot registers them by itself; nobody has to add them by hand.
 */
export const SEED_SITES: { name: string; startUrl: string; city: string; country: string; currency: string }[] = [
  ["Rede Imóveis PE", "https://www.redeimoveispe.com.br/imoveis/a-venda/recife"],
  ["Morada Real", "https://www.moradareal.com.br/imoveis/a-venda/recife"],
  ["Imobiliária Arrecifes", "https://www.arrecifes.com.br/imoveis/a-venda/recife"],
  ["Recife Prime Imóveis", "https://www.recifeprimeimoveis.com.br/imoveis/a-venda/recife"],
  ["Lucena Consultoria Imobiliária", "https://www.lucenaimobiliaria.com/imoveis/a-venda/recife"],
  ["Harry Fernandes", "https://www.harryfernandes.com.br/imoveis/a-venda/recife"],
  ["Imobiliária Edu Imóveis", "https://imobiliariaeduimoveis.com.br/imoveis/a-venda/recife-pe"],
  ["BCI Imobiliária", "https://bciimobiliaria.com.br/imoveis/a-venda/recife-pe"],
  ["Âncora Imobiliária", "https://ancoraimobiliaria.com.br/venda/residencial/recife/"],
  ["JR2 Imobiliária", "https://jr2imobiliaria.com.br/"],
  ["Dreamcasa", "https://www.dreamcasa.com.br/"],
].map(([name, startUrl]) => ({ name, startUrl, city: "Recife", country: "Brazil", currency: "BRL" }));
