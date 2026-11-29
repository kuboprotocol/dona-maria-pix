import crypto from "node:crypto";

/**
 * Chave pública da Maria Pay usada no HMAC-SHA256 do header X-Webhook-Signature.
 * Fonte: https://sniperpay-api-production.up.railway.app/docs (seção "Segurança dos webhooks"); é a mesma para todas as contas.
 * Ela prova a integridade do corpo; quem prova a ORIGEM é o secret do webhook.
 * Pode ser trocada sem deploy de código por MARIAPAY_WEBHOOK_PUBLIC_KEY.
 */
export const MARIAPAY_PUBLIC_HMAC_KEY =
  "5I3sRLuE2aSbSx3PtKzAiWgfK39zN2hp8B7Jhi2xn3QUmpT14ZIaWGNXsm6upvRFoiszscwi9CntL1k3reX0DM6PPam89xz0may1j6cccdmAsd59lsec334CMusPBNcQMGajPLSnMbJO8vm7ERYauGYRB1aJjZkQLwUsYoXl72uRhApzI1l10lYR2QbH33ldJEJfCZfBsYa9KacCigrqIKMh1pUk5oU7362svTjneZskovToAXpx4RuShiBlrEfn";

export function publicHmacKey(): string {
  return process.env.MARIAPAY_WEBHOOK_PUBLIC_KEY?.trim() || MARIAPAY_PUBLIC_HMAC_KEY;
}

export function safeEqual(a: string, b: string): boolean {
  const A = Buffer.from(a, "utf8");
  const B = Buffer.from(b, "utf8");
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

export function signBody(rawBody: string, key = publicHmacKey()): string {
  return crypto.createHmac("sha256", key).update(rawBody).digest("base64");
}

export function verifySignature(rawBody: string, signature: string | null | undefined): boolean {
  if (!signature) return false;
  return safeEqual(signBody(rawBody), signature.trim());
}

export type WebhookCheck = { ok: true } | { ok: false; status: 401 | 503; reason: string };

/** Confere as duas provas que a Maria Pay manda: o secret (origem) e a assinatura HMAC (integridade). */
export function verifyWebhook(args: {
  rawBody: string;
  expectedSecret: string | undefined;
  receivedSecret: string | null | undefined;
  signature: string | null | undefined;
}): WebhookCheck {
  if (!args.expectedSecret) return { ok: false, status: 503, reason: "webhook secret não configurado" };
  if (!args.receivedSecret || !safeEqual(args.receivedSecret, args.expectedSecret)) {
    return { ok: false, status: 401, reason: "secret inválido" };
  }
  if (!verifySignature(args.rawBody, args.signature)) {
    return { ok: false, status: 401, reason: "assinatura inválida" };
  }
  return { ok: true };
}

/** Cobrança dentro do evento (formato do checkout transparente). */
export interface EventCharge {
  id: string;
  externalId?: string | null;
  amount: number;
  status: string;
  receiptUrl?: string | null;
  metadata?: Record<string, unknown>;
}

/** Formato (parcial) dos eventos da Maria Pay: transparent.* (v2) e charge.* (v1, usado também no boleto). */
export interface TransparentEvent {
  id: string;
  event: string;
  apiVersion?: number;
  devMode?: boolean;
  data: {
    transparent?: EventCharge;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [k: string]: any;
  };
}

export function parseEvent(raw: string): TransparentEvent | null {
  try {
    const j = JSON.parse(raw) as TransparentEvent;
    if (!j || typeof j.id !== "string" || typeof j.event !== "string" || typeof j.data !== "object" || !j.data) {
      return null;
    }
    return j;
  } catch {
    return null;
  }
}

/** Eventos que esta loja usa. */
export const PAID_EVENTS = new Set(["transparent.completed", "charge.paid"]);
export const REFUND_EVENTS = new Set(["transparent.refunded", "charge.refunded"]);

/** Pega a cobrança do evento, seja v2 (data.transparent) ou v1 (a cobrança é o próprio data). */
export function chargeOf(evt: TransparentEvent): EventCharge | null {
  const t = evt.data.transparent;
  if (t && typeof t.id === "string") return t;
  const d = evt.data as Record<string, unknown>;
  const inner = (d.charge ?? d) as Record<string, unknown>;
  if (typeof inner.id === "string" && typeof inner.amount === "number") {
    return {
      id: inner.id,
      externalId: (inner.externalId as string | null | undefined) ?? null,
      amount: inner.amount,
      status: String(inner.status ?? ""),
      receiptUrl: (inner.receiptUrl as string | null | undefined) ?? null,
      metadata: (inner.metadata as Record<string, unknown> | undefined) ?? undefined,
    };
  }
  return null;
}
