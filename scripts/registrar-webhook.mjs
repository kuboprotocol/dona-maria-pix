#!/usr/bin/env node
/**
 * Registra o webhook da loja na Maria Pay (POST /v2/webhooks/create).
 * Uso:
 *   MARIAPAY_API_KEY=sp_test_... MARIAPAY_WEBHOOK_SECRET=<32+ caracteres> \
 *   PUBLIC_BASE_URL=https://seu-app.up.railway.app npm run mariapay:webhook
 * A Maria Pay aceita vários webhooks por loja: este só ADICIONA o desta URL (não mexe nos outros).
 * Se já existir um webhook para a mesma URL, não cria outro.
 */
const key = process.env.MARIAPAY_API_KEY;
const secret = process.env.MARIAPAY_WEBHOOK_SECRET;
const base = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
const api = (process.env.MARIAPAY_BASE_URL || "https://sniperpay-api-production.up.railway.app").replace(/\/+$/, "").replace(/\/v[12]$/, "");

if (!key || !secret || !base.startsWith("https://")) {
  console.error("Defina MARIAPAY_API_KEY, MARIAPAY_WEBHOOK_SECRET (32+ caracteres) e PUBLIC_BASE_URL (https).");
  process.exit(1);
}
if (secret.length < 32) {
  console.error("O secret do webhook precisa ter 32 caracteres ou mais.");
  process.exit(1);
}

const endpoint = `${base}/api/webhooks/mariapay`;
const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const list = await fetch(`${api}/v2/webhooks/list?search=${encodeURIComponent(endpoint)}`, { headers }).then((r) => r.json()).catch(() => null);
const existing = (list?.data ?? []).find((w) => w.endpoint === endpoint);
if (existing) {
  console.log("Já existe webhook para", endpoint, "->", existing.id, "(para trocar o secret, exclua-o e rode de novo)");
  process.exit(0);
}

const res = await fetch(`${api}/v2/webhooks/create`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    name: "Dona Maria Pix",
    endpoint,
    secret,
    events: ["transparent.completed", "transparent.refunded"], // o boleto pago também chega como transparent.completed
  }),
});
const json = await res.json().catch(() => ({}));
if (!res.ok || json.error) {
  console.error("Falhou:", res.status, json.error ?? json);
  process.exit(1);
}
console.log("Webhook registrado:", json.data?.id ?? json.data);
