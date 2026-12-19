# Search to Sold

Properties for sale all over the world, listed by real-estate agencies, shown with photos, price and location on a rotating 3D globe.

- **Crawler:** every day a robot (GitHub Actions) reads the real-estate websites added in `/admin` and brings in their listings: photos, price, location and the link to the original page. It follows each site's robots.txt and identifies itself as `SearchToSoldBot`. Photos stay on the agency's site (only the link is stored).
- **Affiliate links:** every "View listing" click goes through `/go/<id>`, which adds the source's affiliate link and counts the click.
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

## Robô de imóveis (crawler)

1. No site, entre com o e-mail de `ADMIN_EMAILS` e abra **/admin**.
2. Adicione o site de cada imobiliária (nome + endereço). Se o anúncio não diz cidade/país, preencha a cidade e o país padrão.
3. Clique em **Testar agora**: lê até 25 páginas em menos de 1 minuto e mostra o resultado.
4. Para a leitura diária completa: GitHub → repositório → **Settings → Secrets and variables → Actions → New repository secret**, crie `KV_REST_API_URL` e `KV_REST_API_TOKEN` com os mesmos valores do Redis que estão na Vercel (Settings → Environment Variables). O workflow `Crawl listings` roda todo dia às 04:17 UTC; para rodar na hora: **Actions → Crawl listings → Run workflow**.

O robô lê os dados estruturados (schema.org / Open Graph) que a maioria dos sites de imobiliária publica para o Google. Sites que bloqueiam robôs no robots.txt são pulados, e a tela de admin avisa. Imóveis que somem do site por 30 dias são removidos.

**Afiliado:** no campo "Link de afiliado" use `{url}` onde entra o link do anúncio (ex.: `https://parceiro.com/track?id=123&u={url}`) ou só o parâmetro (ex.: `ref=searchtosold`). Os cliques aparecem no admin.

O preço (US$ 5/mês) é criado direto no checkout; não precisa criar produto no Stripe.
