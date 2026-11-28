/**
 * Cliente mínimo da API v2 da AbacatePay (https://docs.abacatepay.com).
 * Rotas usadas (checkout transparente Pix):
 *   POST /v2/transparents/create            -> cria a cobrança Pix (brCode + brCodeBase64)
 *   GET  /v2/transparents/check?id=...      -> status da cobrança
 *   POST /v2/transparents/simulate-payment  -> só no Modo Teste: marca como paga e dispara o webhook
 *   POST /v2/webhooks/create                -> registra a URL do webhook (scripts/registrar-webhook.mjs)
 * Autenticação: Authorization: Bearer <chave>. Valores em centavos. Resposta: { data, success, error }.
 */

export const ABACATEPAY_BASE_URL = "https://api.abacatepay.com/v2";

export interface AbacateEnvelope<T> {
  data: T | null;
  success?: boolean;
  error: string | null;
}

export interface AbacatePixCharge {
  id: string;
  amount: number;
  status: string;
  devMode: boolean;
  brCode: string;
  brCodeBase64: string;
  platformFee?: number;
  receiptUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string | null;
  metadata?: Record<string, unknown>;
}

export class AbacatePayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AbacatePayError";
  }
}

export interface CreatePixInput {
  amountCents: number;
  description: string;
  externalId: string;
  expiresInSeconds?: number;
  metadata?: Record<string, string>;
}

export class AbacatePayClient {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = ABACATEPAY_BASE_URL,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new Error("ABACATEPAY_API_KEY ausente");
  }

  /** Chaves do Modo Teste começam com abc_dev_. */
  get isDevKey(): boolean {
    return this.apiKey.startsWith("abc_dev_");
  }

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(this.baseUrl + path, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    let json: AbacateEnvelope<T> | null = null;
    try {
      json = (await res.json()) as AbacateEnvelope<T>;
    } catch {
      /* corpo vazio ou não-JSON */
    }
    if (!res.ok || !json || json.error || json.data == null) {
      throw new AbacatePayError(json?.error ?? `HTTP ${res.status}`, res.status);
    }
    return json.data;
  }

  createPix(input: CreatePixInput) {
    return this.request<AbacatePixCharge>("POST", "/transparents/create", {
      method: "PIX",
      data: {
        amount: input.amountCents,
        description: input.description,
        externalId: input.externalId,
        expiresIn: Math.max(300, input.expiresInSeconds ?? 3600),
        metadata: input.metadata ?? {},
      },
    });
  }

  checkPix(id: string) {
    return this.request<{ id: string; status: string; expiresAt?: string }>(
      "GET",
      `/transparents/check?id=${encodeURIComponent(id)}`,
    );
  }

  simulatePayment(id: string) {
    return this.request<AbacatePixCharge>("POST", `/transparents/simulate-payment?id=${encodeURIComponent(id)}`, {});
  }

  createWebhook(input: { name: string; endpoint: string; secret: string; events: string[] }) {
    return this.request<{ id: string }>("POST", "/webhooks/create", input);
  }
}
