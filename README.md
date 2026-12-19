# Search to Sold

AI that finds properties for sale anywhere in the world and connects investors with the real-estate agencies selling them.

- Login (e-mail and password)
- Rotating 3D globe that marks where the properties found are
- AI search (Claude with web search) across real-estate agencies worldwide
- Agency contacts: e-mail ready to send, phone, website and listing link
- 3 free searches, then **Pro at US$ 5/month** (Stripe subscription)

Built by [Veiga Softwares](https://www.veigasoftwares.com.br).

## Como colocar na Vercel

1. **Novo projeto:** em vercel.com, clique em *Add New → Project* e importe o repositório `vitorneto43/searchtosold`. A Vercel detecta Next.js sozinha.
2. **Banco de dados:** no projeto, vá em *Storage → Create Database → Upstash for Redis* (plano grátis) e conecte ao projeto. As variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN` são criadas automaticamente.
3. **Variáveis de ambiente** (*Settings → Environment Variables*):
   | Nome | Onde conseguir |
   |---|---|
   | `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |
   | `AUTH_SECRET` | qualquer texto longo e aleatório (32+ caracteres) |
   | `STRIPE_SECRET_KEY` | Stripe da conta Search to Sold → Developers → API keys (`sk_live_...`) |
   | `STRIPE_WEBHOOK_SECRET` | passo 5 abaixo (`whsec_...`) |
   Opcionais: `FREE_SEARCHES` (padrão 3), `PRO_PRICE_USD_CENTS` (padrão 500 = US$ 5), `PRO_MONTHLY_SEARCHES` (padrão 100).
4. **Domínio:** em *Settings → Domains*, adicione `searchtosold.net` e `www.searchtosold.net` (depois de apagar o projeto antigo, que hoje usa esses domínios).
5. **Webhook do Stripe:** no Stripe, *Developers → Webhooks → Add endpoint*:
   - URL: `https://www.searchtosold.net/api/stripe/webhook`
   - Eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copie o *Signing secret* (`whsec_...`) para `STRIPE_WEBHOOK_SECRET` e faça *Redeploy*.
6. **Portal do cliente (para cancelar ou trocar cartão):** no Stripe, *Settings → Billing → Customer portal*, clique em *Activate*.

## Rodar no computador

```bash
npm install
cp .env.example .env.local   # preencha as chaves
npm run dev
```

## Custos

Cada busca usa o modelo Claude Opus 5.5 com pesquisa na web. O plano Pro tem um limite mensal (`PRO_MONTHLY_SEARCHES`) para o custo das buscas não passar do valor da assinatura. Acompanhe o gasto em console.anthropic.com.
