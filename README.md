# Search to Sold

Properties for sale all over the world, listed by real-estate agencies, shown with photos, price and location on a rotating 3D globe.

- **Automatic robot:** it finds real-estate agencies on OpenStreetMap (free) and reads the listings on their websites: photos, price, location. Every day it covers 50 big cities, and when someone searches a place with few results it goes there on the spot. It follows each site's robots.txt, skips big portals that forbid robots, and only keeps listings whose photo really opens.
- **Agencies** can also sign up for free and upload properties themselves.
- **Investors** search by city, country, type, max price and bedrooms. Results appear on the globe, with similar properties when there are few exact matches.
- 3 free searches per investor, then **Pro at US$ 5/month** (Stripe).
- No paid AI: search runs on the site's own database; locations come from OpenStreetMap (free). The most similar results are the closest to the place searched, of the same type.

Stack: Next.js 15, Upstash Redis, Vercel Blob, Stripe, react-globe.gl.

## Como publicar na Vercel (passo a passo)

1. **Vercel → Add New → Project** → importe o repositório `vitorneto43/searchtosold` → Deploy.
2. No projeto: **Storage → Create → Upstash for Redis** → conecte ao projeto (as variáveis `KV_REST_API_*` entram sozinhas).
3. **Storage → Create → Blob** → conecte ao projeto (a variável `BLOB_READ_WRITE_TOKEN` entra sozinha). É onde ficam as fotos dos imóveis.
4. **Settings → Environment Variables**, adicione:

   | Variável | Onde pegar |
   |---|---|
   | `AUTH_SECRET` | Qualquer texto longo e aleatório (ex.: `openssl rand -base64 32`) |
   | `STRIPE_SECRET_KEY` | Stripe (conta Search to Sold) → Developers → API keys → Secret key (`sk_live_...`) |
   | `STRIPE_WEBHOOK_SECRET` | Stripe → Developers → Webhooks → endpoint abaixo → Signing secret (`whsec_...`) |
   | `ADMIN_EMAILS` | Seu e-mail de login no site (quem pode abrir `/admin`) |

5. **Stripe → Developers → Webhooks → Add endpoint**
   - URL: `https://www.searchtosold.net/api/stripe/webhook`
   - Eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
6. **Stripe → Settings → Billing → Customer portal** → ativar (para o cliente cancelar/gerenciar a assinatura).
7. **Domínio:** no projeto antigo, remova `searchtosold.net` e `www.searchtosold.net` (Settings → Domains); no projeto novo, adicione os dois. Depois apague o projeto antigo.
8. Redeploy depois de criar as variáveis.

## Robô de imóveis (automático)

Não precisa cadastrar site nenhum. O robô acha as imobiliárias sozinho no mapa (OpenStreetMap) e lê os imóveis delas.

Para ele rodar todo dia, falta só 1 coisa no GitHub: **Settings → Secrets and variables → Actions → New repository secret**, crie `KV_REST_API_URL` e `KV_REST_API_TOKEN` com os mesmos valores do Redis que estão na Vercel (Settings → Environment Variables). Para rodar na hora: **Actions → Crawl listings → Run workflow**.

Em **/admin** (entre com o e-mail de `ADMIN_EMAILS`) você só acompanha: quantos imóveis, quantas imobiliárias, e pode acelerar uma cidade.

O preço (US$ 5/mês) é criado direto no checkout; não precisa criar produto no Stripe.
