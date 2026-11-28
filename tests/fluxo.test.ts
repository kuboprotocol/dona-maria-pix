/**
 * Teste de ponta a ponta do domínio (sem HTTP), com Postgres em WASM (PGlite):
 * conversa -> loja -> pedido -> Pix -> evento de pagamento -> painel.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

beforeAll(() => {
  delete process.env.DATABASE_URL;
  delete process.env.ABACATEPAY_API_KEY; // modo simulado
  delete process.env.LLM_API_KEY; // agente por regras
});

describe("fluxo completo da Dona Maria", () => {
  it("cria a loja pela conversa, vende, recebe e mostra no painel", async () => {
    const { handleOwnerMessage } = await import("@/lib/agent");
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");

    const r1 = await handleOwnerMessage(
      "Oi! Sou a Maria, minha loja se chama Doces da Maria. Vendo brigadeiro a R$ 3,50 e bolo de pote por 12 reais",
      null,
    );
    expect(r1.createdStore).toBe(true);
    expect(r1.store?.slug).toBe("doces-da-maria");
    expect(r1.ownerKey).toMatch(/^dono_/);
    const store = r1.store!;
    const products = await repo.listProducts(store.id);
    expect(products.map((p) => p.priceCents)).toEqual([350, 1200]);

    // Ajuste de preço pela conversa
    const r2 = await handleOwnerMessage("muda o preço do brigadeiro para 4 reais", store);
    expect(r2.reply).toMatch(/R\$ 4,00/);

    // Cliente compra na loja pública: 3 brigadeiros + 1 bolo
    const brig = (await repo.listProducts(store.id)).find((p) => p.name === "Brigadeiro")!;
    const bolo = (await repo.listProducts(store.id)).find((p) => p.name.startsWith("Bolo"))!;
    const order = await repo.createOrder({
      storeId: store.id,
      kind: "loja",
      customerName: "Joana",
      items: [
        { productId: brig.id, name: brig.name, qty: 3, unitCents: brig.priceCents },
        { productId: bolo.id, name: bolo.name, qty: 1, unitCents: bolo.priceCents },
      ],
      totalCents: 3 * 400 + 1200,
      provider: pay.providerName(),
    });
    const withPix = await pay.createPixForOrder(order, store);
    expect(withPix.provider).toBe("simulado");
    expect(withPix.brCode).toMatch(/^000201/);
    expect(withPix.brCodeBase64).toMatch(/^data:image\/png;base64,/);

    // Pagamento confirmado pelo mesmo caminho do webhook
    const paid = await pay.simulatePayment(withPix);
    expect(paid.status).toBe("PAID");

    // Evento repetido não paga duas vezes
    const again = await pay.applyTransparentEvent(
      { id: "log_dup", event: "transparent.completed", data: { transparent: { id: withPix.providerChargeId!, amount: 2400, status: "PAID" } } },
      "abacatepay",
    );
    const dup = await pay.applyTransparentEvent(
      { id: "log_dup", event: "transparent.completed", data: { transparent: { id: withPix.providerChargeId!, amount: 2400, status: "PAID" } } },
      "abacatepay",
    );
    expect(again.handled).toBe(false); // já estava pago
    expect(dup).toMatchObject({ handled: false, reason: "evento repetido" });

    // Pix avulso pelo chat
    const r3 = await handleOwnerMessage("gera um pix de 30 reais pra Ana", store);
    expect(r3.charge?.totalCents).toBe(3000);
    expect(r3.charge?.customerName).toBe("Ana");

    // Painel
    const s = await repo.salesSummary(store.id);
    expect(s).toMatchObject({ paidCount: 1, paidCents: 2400, pendingCount: 1, pendingCents: 3000 });
    const r4 = await handleOwnerMessage("quanto eu já recebi?", store);
    expect(r4.reply).toMatch(/R\$ 24,00/);
  });

  it("valor diferente do pedido não marca como pago", async () => {
    const repo = await import("@/lib/repo");
    const pay = await import("@/lib/payments/service");
    const { store } = await repo.createStore({ name: "Teste Valor" });
    const o = await pay.createPixForOrder(
      await repo.createOrder({ storeId: store.id, kind: "avulsa", items: [], totalCents: 1000, provider: "simulado" }),
      store,
    );
    const r = await pay.applyTransparentEvent(
      { id: "log_valor", event: "transparent.completed", data: { transparent: { id: o.providerChargeId!, amount: 1, status: "PAID" } } },
      "abacatepay",
    );
    expect(r).toMatchObject({ handled: false, reason: "valor diferente do pedido" });
    expect((await repo.getOrder(o.id))?.status).toBe("PENDING");
  });
});
