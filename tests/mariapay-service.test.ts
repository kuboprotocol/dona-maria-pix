/**
 * Serviço de pagamentos com a Maria Pay (fetch falso, PGlite): Pix e boleto, webhook v2 e v1, simular, modos.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const realFetch = globalThis.fetch;
const calls: string[] = [];

beforeAll(() => {
  delete process.env.DATABASE_URL;
  process.env.MARIAPAY_API_KEY = "sp_test_unit";
  process.env.MARIAPAY_BASE_URL = "https://mp.test";
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${url}`);
    const u = String(url);
    const body = init.body ? JSON.parse(String(init.body)) : {};
    let data: Record<string, unknown>;
    if (u.endsWith("/v2/transparents/create") && body.method === "BOLETO") {
      data = { id: "bole_t1", amount: body.data.amount, status: "PENDING", devMode: true, method: "BOLETO", brCode: "0002boleto", brCodeBase64: "data:image/png;base64,AA", identificationNumber: "00091795998", url: "https://mp.test/pay/bole_t1", expiresAt: "2026-12-02T23:59:59.000Z" };
    } else if (u.endsWith("/v2/transparents/create")) {
      data = { id: "pix_char_t1", amount: body.data.amount, status: "PENDING", devMode: true, method: "PIX", brCode: "0002pix", brCodeBase64: "data:image/png;base64,AA", expiresAt: "2026-11-30T12:00:00.000Z" };
    } else if (u.includes("simulate-payment")) {
      data = { id: u.includes("bole_") ? "bole_t1" : "pix_char_t1", amount: 0, status: "PAID", devMode: true, brCode: "", brCodeBase64: "" };
    } else if (u.includes("/v2/transparents/get")) {
      data = { id: "x", amount: 0, status: "PENDING", devMode: true, brCode: "", brCodeBase64: "" };
    } else {
      return new Response(JSON.stringify({ data: null, error: "rota desconhecida" }), { status: 404 });
    }
    return new Response(JSON.stringify({ data, error: null, success: true }), { status: 200 });
  }) as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  delete process.env.MARIAPAY_API_KEY;
  delete process.env.MARIAPAY_BASE_URL;
});

describe("Maria Pay no serviço de pagamentos", () => {
  it("modo de teste, Pix pela API e confirmação pelo webhook v2 (idempotente)", async () => {
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");
    expect(pay.paymentMode()).toBe("mariapay-teste");
    expect(pay.providerName()).toBe("mariapay");
    expect(pay.boletoAvailable()).toBe(true);

    const { store } = await repo.createStore({ name: "Pastel da Ana" });
    const order = await repo.createOrder({ storeId: store.id, kind: "loja", items: [], totalCents: 1500, provider: pay.providerName() });
    const withPix = await pay.createPixForOrder(order, store);
    expect(withPix).toMatchObject({ provider: "mariapay", paymentMethod: "PIX", providerChargeId: "pix_char_t1", brCode: "0002pix", devMode: true });
    expect(withPix.expiresAt).toBe("2026-11-30T12:00:00.000Z");

    const evt = { id: "log_mp_1", event: "transparent.completed", data: { transparent: { id: "pix_char_t1", amount: 1500, status: "PAID" } } };
    expect(await pay.applyTransparentEvent(evt, "mariapay")).toMatchObject({ handled: true, status: "PAID" });
    expect(await pay.applyTransparentEvent(evt, "mariapay")).toMatchObject({ handled: false, reason: "evento repetido" });
    expect((await repo.getOrder(order.id))!.status).toBe("PAID");
  });

  it("boleto: CPF obrigatório, linha digitável salva, confirmação pelo charge.paid", async () => {
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");
    const { store } = await repo.createStore({ name: "Bolos da Bia" });
    const order = await repo.createOrder({ storeId: store.id, kind: "loja", items: [], totalCents: 900, provider: "mariapay", paymentMethod: "BOLETO" });

    await expect(pay.createBoletoForOrder(order, store, { name: "Bia", taxId: "123" })).rejects.toThrow(/CPF ou CNPJ/);
    const b = await pay.createBoletoForOrder(order, store, { name: "Bia", taxId: "529.982.247-25" });
    expect(b).toMatchObject({ paymentMethod: "BOLETO", providerChargeId: "bole_t1", boletoLine: "00091795998", boletoUrl: "https://mp.test/pay/bole_t1" });

    const r = await pay.applyTransparentEvent(
      { id: "log_mp_b1", event: "charge.paid", data: { id: "bole_t1", kind: "boleto", amount: 900, status: "PAID", metadata: { orderId: order.id } } },
      "mariapay",
    );
    expect(r).toMatchObject({ handled: true, status: "PAID" });

    const o2 = await repo.createOrder({ storeId: store.id, kind: "loja", items: [], totalCents: 200, provider: "mariapay", paymentMethod: "BOLETO" });
    await expect(pay.createBoletoForOrder(o2, store, { name: "Bia", taxId: "52998224725" })).rejects.toThrow(/mínimo do boleto/);
  });

  it("simular pagamento usa a rota oficial de teste e marca pago", async () => {
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");
    const { store } = await repo.createStore({ name: "Coxinha do Zé" });
    const o = await repo.createOrder({ storeId: store.id, kind: "avulsa", items: [], totalCents: 700, provider: "mariapay" });
    await repo.attachCharge(o.id, { chargeId: "pix_char_sim", brCode: "x", brCodeBase64: "x", expiresAt: null, devMode: true });
    calls.length = 0;
    const paid = await pay.simulatePayment((await repo.getOrder(o.id))!);
    expect(calls[0]).toBe("POST https://mp.test/v2/transparents/simulate-payment?id=pix_char_sim");
    expect(paid.status).toBe("PAID");
  });

  it("recusa chave de produção sem liberação explícita", async () => {
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");
    process.env.MARIAPAY_API_KEY = "sp_live_x";
    try {
      expect(pay.paymentMode()).toBe("mariapay-producao");
      const { store } = await repo.createStore({ name: "Loja Live" });
      const o = await repo.createOrder({ storeId: store.id, kind: "loja", items: [], totalCents: 500, provider: "mariapay" });
      await expect(pay.createPixForOrder(o, store)).rejects.toThrow(/sp_test_/);
    } finally {
      process.env.MARIAPAY_API_KEY = "sp_test_unit";
    }
  });
});
