import crypto from "node:crypto";

/**
 * Chave pública da AbacatePay usada no HMAC-SHA256 do header X-Webhook-Signature.
 * Fonte: https://docs.abacatepay.com/pages/notificacoes/seguranca (é a mesma para todas as contas).
 * Ela prova a integridade do corpo; quem prova a ORIGEM é o secret do webhook.
 */
export const ABACATEPAY_PUBLIC_HMAC_KEY =
  "t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9";

export function safeEqual(a: string, b: string): boolean {
  const A = Buffer.from(a, "utf8");
  const B = Buffer.from(b, "utf8");
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

export function signBody(rawBody: string): string {
  return crypto.createHmac("sha256", ABACATEPAY_PUBLIC_HMAC_KEY).update(rawBody).digest("base64");
}

export function verifySignature(rawBody: string, signature: string | null | undefined): boolean {
  if (!signature) return false;
  return safeEqual(signBody(rawBody), signature);
}

export type WebhookCheck = { ok: true } | { ok: false; status: 401 | 503; reason: string };

/** Confere as duas provas que a AbacatePay manda: o secret (origem) e a assinatura HMAC (integridade). */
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

/** Formato (parcial) dos eventos transparent.* da API v2. */
export interface TransparentEvent {
  id: string;
  event: string;
  apiVersion?: number;
  devMode?: boolean;
  data: {
    transparent?: {
      id: string;
      externalId?: string | null;
      amount: number;
      status: string;
      receiptUrl?: string | null;
      metadata?: Record<string, unknown>;
    };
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
