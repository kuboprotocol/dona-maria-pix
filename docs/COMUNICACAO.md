# E-mail e mensagens (Dona Maria)

> Este repositório é a versão do Hack Brasil. A comunicação foi feita no **app Dona Maria** (https://donamariapix.app),
> que é o produto que continua. A documentação completa fica lá, em `docs/comunicacao/` (repositório privado da Vertal).
> Estado em 2026-12-02: **em teste**, desligado para o público.

## O que a dona da loja ganha

- **Um e-mail com o nome da loja, grátis**: comprou `fabianalingerie.com`, ganha `suporte@fabianalingerie.com`,
  pela Vertal Solutions (o e-mail próprio da Vertal). O que chega aparece na Dona Maria, vira cliente no CRM e,
  se ela quiser, vai também para o Gmail dela. Responder sai como suporte@.
- **Domínio comprado pela Vertal (vertal.app)**: o e-mail da loja e o site ficam ligados sozinhos. Enquanto o balcão
  não abre, o botão "Comprar domínio" leva para `vertal.dev/domains`.
- **Cobrança por e-mail, SMS e WhatsApp**: o link do Maria Pay (Pix ou boleto) vai para o cliente pelo canal que
  ela escolher. Sempre com o "sim" dela antes.
- **Novidades por e-mail (e-mail marketing)**: só para quem aceitou receber, com o link "Não quero mais receber"
  em todo e-mail (LGPD).

## Quanto dá para mandar

| | Grátis | Pro |
|---|---|---|
| E-mails + SMS por dia | 100 | 1.000 |
| E-mails + SMS por mês | 1.500 | 15.000 |
| Apoio da equipe Vertal | sim | na frente da fila |
| Preço | R$ 0 | R$ 99 por mês |

Toda loja já começa no Grátis, sem configurar nada. Perto do fim (80%) e no limite, a Dona Maria oferece o Pro na
conversa com um toque; o pagamento é da **Vertal Solutions** (cartão, pela Stripe). Pagou, o Pro liga na hora.
Pagamento falhou: o Pro continua 3 dias e depois a loja volta ao Grátis, sem perder nada.
Estado em 2026-12-02: **modo de teste**, nada cobrado.

## Regras

- Nada sai para cliente sem a dona ver e tocar em "Sim, mandar".
- Quem pediu para sair não recebe mais.
- Tetos por dia para não virar spam.
- E-mail e SMS próprios da Vertal (sem Resend, Brevo, SendGrid ou Twilio).
