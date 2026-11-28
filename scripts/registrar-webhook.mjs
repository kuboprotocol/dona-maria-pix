#!/usr/bin/env node
/**
 * Registra o webhook da loja na AbacatePay (POST /v2/webhooks/create).
 * Uso:
 *   ABACATEPAY_API_KEY=abc_dev_... ABACATEPAY_WEBHOOK_SECRET=<32+ caracteres> \
 *   PUBLIC_BASE_URL=https://seu-app.up.railway.app npm run abacate:webhook
 * O webhook criado pela API fica no ambiente da chave (Modo Teste ou produção).
 */
const key = process.env.ABACATEPAY_API_KEY;
const secret = process.env.ABACATEPAY_WEBHOOK_SECRET;
const base = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");

if (!key || !secret || !base.startsWith("https://")) {
  console.error("Defina ABACATEPAY_API_KEY, ABACATEPAY_WEBHOOK_SECRET (32+ caracteres) e PUBLIC_BASE_URL (https).");
  process.exit(1);
}
if (secret.length < 32) {
  console.error("O secret do webhook precisa ter 32 caracteres ou mais.");
  process.exit(1);
}

const res = await fetch("https://api.abacatepay.com/v2/webhooks/create", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "Dona Maria Pix",
    endpoint: `${base}/api/webhooks/abacatepay`,
    secret,
    events: ["transparent.completed", "transparent.refunded"],
  }),
});
const json = await res.json().catch(() => ({}));
if (!res.ok || json.error) {
  console.error("Falhou:", res.status, json.error ?? json);
  process.exit(1);
}
console.log("Webhook registrado:", json.data?.id ?? json.data);
