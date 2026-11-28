# Dona Maria Pix 💜

**Sua lojinha online e seu Pix, numa conversa.**
Agente de IA que, a partir de uma conversa no estilo WhatsApp, monta o catálogo, a página pública da loja e as cobranças Pix (via **AbacatePay**) de um pequeno comércio. O webhook confirma o pagamento e o painel mostra quanto entrou.

> Hack Brasil 2026 · Trilha **05 – Pagamentos & Finanças** · Time **Vertal**

- **Demo no ar:** https://dona-maria-pix.up.railway.app
- **Loja de exemplo:** https://dona-maria-pix.up.railway.app/loja/doces-da-dona-maria
- **Painel de exemplo (aberto ao júri):** https://dona-maria-pix.up.railway.app/painel/doces-da-dona-maria
- **Healthcheck (mostra os modos ativos):** https://dona-maria-pix.up.railway.app/api/health

![Landing](docs/screenshots/01-landing.png)

---

## O problema

A Dona Maria faz brigadeiro, bolo de pote e marmita. Vende pelo WhatsApp, recebe Pix na chave do celular, confere o extrato do banco um por um e anota no caderno quem já pagou. Montar uma loja online exige cadastro de produto campo a campo, integração de pagamento e alguém "de TI". Resultado: a maior parte dos microempreendedores fica de fora do comércio digital organizado, perde venda e mistura o dinheiro.

## A solução

A Dona Maria só **conversa**:

> "Oi! Sou a Maria, minha loja se chama Doces da Maria. Vendo brigadeiro a R$ 3,50, bolo de pote de ninho por 12 reais e marmita caseira 22 reais"

e o agente:

1. **Cria a loja e o catálogo** (nome, preço, descrição, emoji) e devolve um **link público** para mandar no WhatsApp.
2. A cliente escolhe os produtos e clica em **Pagar com Pix**: o servidor recalcula o total e cria a cobrança na **API v2 da AbacatePay** (checkout transparente), com **QR Code e copia-e-cola**.
3. O **webhook** da AbacatePay (`transparent.completed`) marca o pedido como **pago**; o painel atualiza sozinho.
4. Pelo mesmo chat ela continua tocando o negócio: *"muda o preço do brigadeiro para 4 reais"*, *"acabou o bolo, tira da loja"*, *"gera um Pix de 25 reais pra Joana"*, *"quanto eu já recebi?"*.

| Conversa → loja criada | Painel da dona |
|---|---|
| ![Conversa](docs/screenshots/02-conversa-cria-loja.png) | ![Painel](docs/screenshots/03-painel-catalogo.png) |

| Loja pública | Pix (QR + copia-e-cola) | Pago (webhook) |
|---|---|---|
| ![Loja](docs/screenshots/04-loja-publica.png) | ![Pix](docs/screenshots/05-pix-qrcode.png) | ![Pago](docs/screenshots/06-pago.png) |

![Pix avulso pelo chat e pedidos no painel](docs/screenshots/07-painel-pedidos-pix-avulso.png)

---

## Arquitetura

```mermaid
flowchart LR
  subgraph Dona["Dona Maria (painel)"]
    C[Chat estilo WhatsApp]
  end
  subgraph Cliente["Cliente final"]
    L[/loja/slug/] --> P[/pedido/id/]
  end
  C -->|POST /api/agent| A[Agente]
  A -->|plano JSON| LLM[(LLM Cerebras<br/>gpt-oss-120b)]
  A -.->|falhou / sem chave| R[Parser de regras pt-BR]
  A -->|zod valida| X[Executor de ações]
  X --> DB[(Postgres)]
  X -->|Pix avulso| PAY
  L -->|POST /api/orders<br/>total recalculado no servidor| PAY[Serviço de pagamentos]
  PAY -->|POST /v2/transparents/create| AB[(AbacatePay API v2)]
  AB -->|webhook transparent.completed<br/>secret + HMAC-SHA256| W[/api/webhooks/abacatepay/]
  W -->|idempotente| DB
  P -->|polling + GET /v2/transparents/check| PAY
```

**Princípio central: a IA propõe, o código decide.** O LLM nunca toca no banco nem no dinheiro. Ele só devolve um *plano* em JSON (`create_store`, `add_products`, `update_product`, `remove_product`, `update_store`, `create_charge`, `sales_summary`, `share_link`). O plano passa por um schema **zod** (tipos, limites de preço, tamanho de texto), e um executor determinístico aplica as ações. A resposta que a Dona Maria lê sobre o que foi feito é gerada pelo executor, não pelo modelo (sem "alucinação de preço").

**Nunca quebra na hora H.** Se não houver chave de LLM, se o modelo demorar mais de 12 s ou responder fora do formato, o mesmo plano é produzido por um **parser de regras em português coloquial** (entende "R$ 3,50", "12 reais", "por 8", listas em linhas, "pra Joana", "acabou o bolo"...).

### Integração AbacatePay (API v2)

Endpoints reais usados (documentação: https://docs.abacatepay.com):

| Uso | Rota |
|---|---|
| Criar cobrança Pix (QR `brCodeBase64` + copia-e-cola `brCode`) | `POST /v2/transparents/create` com `method: "PIX"`, `amount` em centavos, `externalId` = id do pedido (idempotência), `metadata.orderId` |
| Conferir status (plano B se o webhook atrasar) | `GET /v2/transparents/check?id=pix_char_...` |
| Simular pagamento no Modo Teste | `POST /v2/transparents/simulate-payment?id=...` (dispara o webhook) |
| Registrar webhook | `POST /v2/webhooks/create` (`npm run abacate:webhook`) |
| Receber pagamento | Webhook `transparent.completed` / `transparent.refunded` em `POST /api/webhooks/abacatepay` |

Segurança do webhook, seguindo a página oficial de segurança:
- confere o **secret** (`X-Webhook-Secret` ou `?webhookSecret=`) em **tempo constante** → prova a origem;
- valida a **assinatura HMAC-SHA256** do **corpo bruto** (`X-Webhook-Signature`) com a chave pública da AbacatePay → prova a integridade;
- grava cada evento em `webhook_events` (chave = id do evento) → **idempotente**, evento repetido não paga duas vezes;
- confere se o **valor** do evento é o mesmo do pedido antes de marcar como pago.

Outras travas: o total do carrinho é sempre **recalculado no servidor** a partir do catálogo; a descrição do Pix é limpa de acentos/emoji (a API recusa emoji); só chave do **Modo Teste** (`abc_dev_`) é aceita, salvo `ALLOW_PRODUCTION_PAYMENTS=true`; o botão "Simular pagamento" não existe em produção; limite de requisições por IP nas rotas do agente e de pedidos; chave de dona da loja em cookie `httpOnly`.

### Modo simulado (rotulado)

Sem `ABACATEPAY_API_KEY` o app entra em **modo simulado**, sempre sinalizado na interface (selo amarelo "Pix SIMULADO" e aviso no QR). Ele gera um BR Code no padrão EMV do Banco Central (com CRC16 válido e chave Pix aleatória, não registrada) e o botão "Simular pagamento" monta **o mesmo formato de evento** `transparent.completed` da AbacatePay e o passa pelo **mesmo código** do webhook. Basta colocar a chave do Modo Teste para trocar para cobranças reais da API, sem mudar nada no código.

### Stack

- **Next.js 15 (App Router) + TypeScript + Tailwind** e componentes no padrão **shadcn/ui** (tema escuro, roxo neon).
- **Postgres** (Railway) via `postgres`; localmente e nos testes, **PGlite** (Postgres em WASM), sem instalar nada.
- **LLM:** qualquer API compatível com OpenAI; padrão **Cerebras `gpt-oss-120b`** (free tier), JSON mode.
- **zod** para validar tudo que vem do LLM e das requisições; **qrcode** para o QR do modo simulado.
- **Vitest**: 26 testes (parser pt-BR, BR Code/CRC, webhook HMAC, cliente AbacatePay com fetch falso, fluxo ponta a ponta conversa → loja → pedido → Pix → pagamento → painel).

```
src/
  app/                      páginas (landing, /painel, /painel/[slug], /loja/[slug], /pedido/[id]) e rotas /api
  components/               chat, painel, vitrine, cartão do Pix, ui/ (estilo shadcn)
  lib/agent/                schema (zod), llm.ts (planejador), rules.ts (parser pt-BR), index.ts (executor)
  lib/payments/             abacatepay.ts (cliente v2), webhook.ts (secret + HMAC), service.ts, brcode.ts
  lib/                      db.ts (Postgres/PGlite), schema.ts (SQL), repo.ts (acesso a dados)
tests/                      Vitest
scripts/                    registrar-webhook.mjs, demo/screenshots.py
```

---

## Como rodar

Requisitos: Node 20+.

```bash
git clone https://github.com/kuboprotocol/dona-maria-pix.git
cd dona-maria-pix
npm install
cp .env.example .env.local   # opcional: sem nada preenchido roda em modo simulado + regras + PGlite
npm run dev                  # http://localhost:3000
```

Testes, tipos e build:

```bash
npm test
npm run typecheck
npm run build && npm start
```

### Com a AbacatePay de verdade (Modo Teste)

1. Crie uma chave de API no **Modo Teste** da AbacatePay (começa com `abc_dev_`) com as permissões `TRANSPARENT:CREATE`, `TRANSPARENT:READ` e `WEBHOOK:CREATE`.
2. Defina `ABACATEPAY_API_KEY`, um `ABACATEPAY_WEBHOOK_SECRET` aleatório com 32+ caracteres e `PUBLIC_BASE_URL` (HTTPS público).
3. Registre o webhook: `npm run abacate:webhook`.
4. Faça um pedido: o QR vem da API; "Simular pagamento" chama `simulate-payment` e o webhook real confirma.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Postgres. Vazio = PGlite em memória (`PGLITE_DIR` para gravar em disco). |
| `ABACATEPAY_API_KEY` | Chave do Modo Teste (`abc_dev_...`). Vazio = modo simulado. |
| `ABACATEPAY_WEBHOOK_SECRET` | Secret do webhook (32+ caracteres). |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | LLM compatível com OpenAI (padrão Cerebras `gpt-oss-120b`). Vazio = parser de regras. |
| `PUBLIC_BASE_URL` | URL pública (links da loja e registro do webhook). |

### Deploy

A demo roda no **Railway** (serviço Next.js + Postgres com volume). `railway.json` define o build, o start e o healthcheck em `/api/health`.

---

## Impacto

- O Brasil tem **mais de 13 milhões de MEIs ativos**, cerca de 55% dos pequenos negócios ([DataSebrae](https://datasebrae.com.br/mei/)). Muitos já recebem por Pix, mas sem catálogo, sem link de venda e sem baixa automática.
- Zero formulário: quem sabe mandar áudio e mensagem no WhatsApp consegue ter loja, link e cobrança com baixa automática.
- Cada Pix tem QR único por pedido e confirmação automática: acaba o "manda o comprovante" e o caderno de fiado.

## Próximos passos

- Canal WhatsApp de verdade (WhatsApp Business API) e entrada por **áudio** (transcrição).
- Subcontas e **split** da AbacatePay para associações/feiras com várias vendedoras.
- Estoque, agenda de encomendas e lembrete de cobrança.
- Fotos de produto geradas a partir da descrição.

## Equipe — Time Vertal

- **Laércio Borges** (líder)
- **Erik Henrique Aguiar**

Código criado do zero para o Hack Brasil 2026 neste repositório. Sem tokens ou cripto.

## Licença

[MIT](LICENSE) — o júri (e qualquer pessoa) pode ler, rodar e testar.
