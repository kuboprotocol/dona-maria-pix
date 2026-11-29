import { describe, expect, it } from "vitest";
import { MariaPayClient, MariaPayError, normalizeBaseUrl, validTaxId } from "@/lib/payments/mariapay";

function fakeFetch(handler: (url: string, init: RequestInit) => { status: number; body: unknown }) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { f, calls };
}

const BASE = "https://sniperpay-api-production.up.railway.app";

describe("cliente Maria Pay", () => {
  it("cria Pix no checkout transparente /v2 com Bearer e centavos", async () => {
    const { f, calls } = fakeFetch(() => ({
      status: 200,
      body: { data: { id: "pix_char_1", amount: 2400, status: "PENDING", devMode: true, brCode: "000201...", brCodeBase64: "data:image/png;base64,AA" }, error: null, success: true },
    }));
    const c = new MariaPayClient("sp_test_123", BASE, f);
    const r = await c.createPix({ amountCents: 2400, description: "Pedido 1001", externalId: "ped_1", metadata: { orderId: "ped_1" } });
    expect(r.id).toBe("pix_char_1");
    expect(calls[0].url).toBe(`${BASE}/v2/transparents/create`);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer sp_test_123");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      method: "PIX",
      data: { amount: 2400, description: "Pedido 1001", externalId: "ped_1", expiresIn: 3600, metadata: { orderId: "ped_1" } },
    });
    expect(c.isTestKey).toBe(true);
    expect(new MariaPayClient("sp_live_x", BASE, f).isTestKey).toBe(false);
  });

  it("cria boleto com nome e CPF do cliente", async () => {
    const { f, calls } = fakeFetch(() => ({
      status: 200,
      body: { data: { id: "bole_1", amount: 900, status: "PENDING", devMode: true, method: "BOLETO", brCode: "0002", brCodeBase64: "", identificationNumber: "0009179", url: `${BASE}/pay/bole_1` }, error: null },
    }));
    const r = await new MariaPayClient("sp_test_1", BASE, f).createBoleto({
      amountCents: 900,
      description: "Pedido 1002",
      externalId: "ped_2",
      customer: { name: "Ana", taxId: "52998224725" },
    });
    expect(r.identificationNumber).toBe("0009179");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.method).toBe("BOLETO");
    expect(body.data.customer).toEqual({ name: "Ana", taxId: "52998224725" });
  });

  it("transforma o envelope de erro em exceção", async () => {
    const { f } = fakeFetch(() => ({ status: 401, body: { data: null, error: "Invalid or inactive API key" } }));
    const c = new MariaPayClient("sp_test_x", BASE, f);
    await expect(c.getCharge("pix_char_1")).rejects.toThrow(MariaPayError);
  });

  it("simula pagamento: Pix pela rota v2, boleto pela rota v1", async () => {
    const { f, calls } = fakeFetch(() => ({ status: 200, body: { data: { id: "x", status: "PAID", amount: 100, devMode: true, brCode: "", brCodeBase64: "" }, error: null } }));
    const c = new MariaPayClient("sp_test_x", BASE, f);
    await c.simulatePayment("pix_char_1");
    await c.simulatePayment("bole_9");
    expect(calls[0].url).toBe(`${BASE}/v2/transparents/simulate-payment?id=pix_char_1`);
    expect(calls[1].url).toBe(`${BASE}/v1/boletos/bole_9/simulate-payment`);
    expect(calls.every((x) => x.init.method === "POST")).toBe(true);
  });

  it("aceita base URL com ou sem /v2 e barra final", () => {
    expect(normalizeBaseUrl(`${BASE}/v2/`)).toBe(BASE);
    expect(normalizeBaseUrl(undefined)).toBe(BASE);
    expect(normalizeBaseUrl("https://pay.exemplo.com/")).toBe("https://pay.exemplo.com");
  });

  it("valida CPF e CNPJ para o boleto", () => {
    expect(validTaxId("529.982.247-25")).toBe("52998224725");
    expect(validTaxId("11.222.333/0001-81")).toBe("11222333000181");
    expect(validTaxId("111.111.111-11")).toBeNull();
    expect(validTaxId("529.982.247-24")).toBeNull();
    expect(validTaxId("")).toBeNull();
  });
});
