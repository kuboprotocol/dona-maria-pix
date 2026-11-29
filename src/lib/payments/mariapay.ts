/**
 * Cliente mínimo da API da Maria Pay — a infraestrutura de pagamentos própria da Vertal Company.
 * Base: MARIAPAY_BASE_URL (padrão https://sniperpay-api-production.up.railway.app).
 *
 * Rotas usadas (checkout transparente, /v2):
 *   POST /v2/transparents/create            -> cria o Pix (brCode + brCodeBase64) ou o boleto (+ linha digitável e url)
 *   GET  /v2/transparents/get?id=...        -> status da cobrança (Pix ou boleto)
 *   POST /v2/transparents/simulate-payment  -> só com chave de teste (sp_test_): marca o Pix como pago e dispara o webhook
 *   POST /v1/boletos/:id/simulate-payment   -> idem para boleto (chave de teste)
 *   POST /v2/webhooks/create                -> registra a URL do webhook (scripts/registrar-webhook.mjs)
 * Autenticação: Authorization: Bearer <chave>. Valores em centavos. Resposta: { data, success, error }.
 *
 * Taxas da Maria Pay: Pix R$ 0,99 e boleto R$ 3,49, cobradas só quando o pagamento entra.
 */

export const MARIAPAY_DEFAULT_BASE_URL = "https://sniperpay-api-production.up.railway.app";

export interface MariaPayEnvelope<T> {
  data: T | null;
  success?: boolean;
  error: string | null;
}

export interface MariaPayCharge {
  id: string;
  amount: number;
  status: string;
  devMode: boolean;
  method?: "PIX" | "BOLETO" | string;
  brCode: string;
  brCodeBase64: string;
  platformFee?: number;
  receiptUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string | null;
  metadata?: Record<string, unknown>;
  /** Só boleto */
  barCode?: string | null;
  identificationNumber?: string | null;
  url?: string | null;
  dueDate?: string | null;
}

export class MariaPayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "MariaPayError";
  }
}

export interface CreatePixInput {
  amountCents: number;
  description: string;
  externalId: string;
  expiresInSeconds?: number;
  metadata?: Record<string, string>;
}

export interface CreateBoletoInput extends CreatePixInput {
  customer: { name: string; taxId: string };
}

export const MIN_BOLETO_CENTS = 300; // mínimo da Maria Pay para boleto: R$ 3,00

export function normalizeBaseUrl(raw: string | undefined | null): string {
  const base = (raw ?? "").trim() || MARIAPAY_DEFAULT_BASE_URL;
  return base.replace(/\/+$/, "").replace(/\/v[12]$/, "");
}

export class MariaPayClient {
  private readonly baseUrl: string;
  constructor(
    private readonly apiKey: string,
    baseUrl?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new Error("MARIAPAY_API_KEY ausente");
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  /** Chaves de teste começam com sp_test_ (nenhum dinheiro real entra; simulate-payment liberado). */
  get isTestKey(): boolean {
    return this.apiKey.startsWith("sp_test_");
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
    let json: MariaPayEnvelope<T> | null = null;
    try {
      json = (await res.json()) as MariaPayEnvelope<T>;
    } catch {
      /* corpo vazio ou não-JSON */
    }
    if (!res.ok || !json || json.error || json.data == null) {
      throw new MariaPayError(json?.error ?? `HTTP ${res.status}`, res.status);
    }
    return json.data;
  }

  createPix(input: CreatePixInput) {
    return this.request<MariaPayCharge>("POST", "/v2/transparents/create", {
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

  createBoleto(input: CreateBoletoInput) {
    return this.request<MariaPayCharge>("POST", "/v2/transparents/create", {
      method: "BOLETO",
      data: {
        amount: input.amountCents,
        description: input.description,
        externalId: input.externalId,
        customer: { name: input.customer.name, taxId: input.customer.taxId },
        metadata: input.metadata ?? {},
      },
    });
  }

  getCharge(id: string) {
    return this.request<MariaPayCharge>("GET", `/v2/transparents/get?id=${encodeURIComponent(id)}`);
  }

  /** Só com chave de teste. Pix pela rota v2; boleto pela rota v1 (a v2 só simula Pix). */
  simulatePayment(id: string) {
    if (id.startsWith("bole_")) {
      return this.request<MariaPayCharge>("POST", `/v1/boletos/${encodeURIComponent(id)}/simulate-payment`, {});
    }
    return this.request<MariaPayCharge>("POST", `/v2/transparents/simulate-payment?id=${encodeURIComponent(id)}`, {});
  }

  createWebhook(input: { name: string; endpoint: string; secret: string; events: string[] }) {
    return this.request<{ id: string }>("POST", "/v2/webhooks/create", input);
  }
}

/** CPF ou CNPJ com dígitos verificadores válidos (o boleto exige). Devolve só os dígitos, ou null. */
export function validTaxId(raw: string | null | undefined): string | null {
  const d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 11) {
    if (/^(\d)\1{10}$/.test(d)) return null;
    const calc = (n: number) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
      const r = (s * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return calc(9) === Number(d[9]) && calc(10) === Number(d[10]) ? d : null;
  }
  if (d.length === 14) {
    if (/^(\d)\1{13}$/.test(d)) return null;
    const calc = (n: number) => {
      const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const s = w.reduce((acc, wi, i) => acc + wi * Number(d[i]), 0);
      const r = s % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === Number(d[12]) && calc(13) === Number(d[13]) ? d : null;
  }
  return null;
}
