import { describe, expect, it } from "vitest";
import { AbacatePayClient, AbacatePayError } from "@/lib/payments/abacatepay";

function fakeFetch(handler: (url: string, init: RequestInit) => { status: number; body: unknown }) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("cliente AbacatePay v2", () => {
  it("cria Pix no checkout transparente com Bearer e centavos", async () => {
    const { f, calls } = fakeFetch(() => ({
      status: 200,
      body: { data: { id: "pix_char_1", amount: 2400, status: "PENDING", devMode: true, brCode: "000201...", brCodeBase64: "data:image/png;base64,AA" }, error: null, success: true },
    }));
    const c = new AbacatePayClient("abc_dev_123", "https://api.abacatepay.com/v2", f);
    const r = await c.createPix({ amountCents: 2400, description: "Pedido 1001", externalId: "ped_1", metadata: { orderId: "ped_1" } });
    expect(r.id).toBe("pix_char_1");
    expect(calls[0].url).toBe("https://api.abacatepay.com/v2/transparents/create");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer abc_dev_123");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      method: "PIX",
      data: { amount: 2400, description: "Pedido 1001", externalId: "ped_1", expiresIn: 3600, metadata: { orderId: "ped_1" } },
    });
    expect(c.isDevKey).toBe(true);
  });

  it("transforma o envelope de erro em exceção", async () => {
    const { f } = fakeFetch(() => ({ status: 401, body: { data: null, error: "Invalid or inactive API key" } }));
    const c = new AbacatePayClient("abc_dev_x", undefined, f);
    await expect(c.checkPix("pix_char_1")).rejects.toThrow(AbacatePayError);
  });

  it("simula pagamento pela rota oficial do Modo Teste", async () => {
    const { f, calls } = fakeFetch(() => ({ status: 200, body: { data: { id: "pix_char_1", status: "PAID", amount: 100, devMode: true, brCode: "", brCodeBase64: "" }, error: null } }));
    await new AbacatePayClient("abc_dev_x", undefined, f).simulatePayment("pix_char_1");
    expect(calls[0].url).toBe("https://api.abacatepay.com/v2/transparents/simulate-payment?id=pix_char_1");
    expect(calls[0].init.method).toBe("POST");
  });
});
