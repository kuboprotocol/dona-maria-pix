import { NextResponse } from "next/server";
import { PAID_EVENTS, REFUND_EVENTS, parseEvent, verifyWebhook } from "@/lib/payments/webhook";
import { applyTransparentEvent } from "@/lib/payments/service";

export const dynamic = "force-dynamic";

/**
 * Webhook da Maria Pay. Confere:
 *  1) o secret (header X-Webhook-Secret ou ?webhookSecret=) em tempo constante  -> origem
 *  2) a assinatura HMAC-SHA256 do corpo BRUTO (X-Webhook-Signature)            -> integridade
 * Depois aplica o evento de forma idempotente (tabela webhook_events).
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const url = new URL(req.url);
  const check = verifyWebhook({
    rawBody,
    expectedSecret: process.env.MARIAPAY_WEBHOOK_SECRET,
    receivedSecret: req.headers.get("x-webhook-secret") ?? url.searchParams.get("webhookSecret"),
    signature: req.headers.get("x-webhook-signature"),
  });
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: check.status });

  const evt = parseEvent(rawBody);
  if (!evt) return NextResponse.json({ error: "corpo inválido" }, { status: 400 });

  if (!PAID_EVENTS.has(evt.event) && !REFUND_EVENTS.has(evt.event)) {
    return NextResponse.json({ received: true, handled: false, reason: "evento não usado" });
  }
  try {
    const result = await applyTransparentEvent(evt, "mariapay");
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    console.error("[webhook mariapay]", err);
    return NextResponse.json({ error: "erro ao processar" }, { status: 500 }); // a Maria Pay tenta de novo
  }
}
