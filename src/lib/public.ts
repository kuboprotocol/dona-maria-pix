import type { Order, Product, Store } from "./types";

/** Visão pública de um pedido (o que a página do Pix e o chat mostram). */
export function publicOrder(o: Order, store: Pick<Store, "name" | "slug">) {
  return {
    id: o.id,
    code: o.code,
    kind: o.kind,
    status: o.status,
    totalCents: o.totalCents,
    items: o.items,
    customerName: o.customerName,
    provider: o.provider,
    paymentMethod: o.paymentMethod,
    boletoLine: o.boletoLine,
    boletoUrl: o.boletoUrl,
    devMode: o.devMode,
    brCode: o.brCode,
    brCodeBase64: o.brCodeBase64,
    receiptUrl: o.receiptUrl,
    expiresAt: o.expiresAt,
    paidAt: o.paidAt,
    createdAt: o.createdAt,
    store: { name: store.name, slug: store.slug },
  };
}
export type PublicOrder = ReturnType<typeof publicOrder>;

export function publicProduct(p: Product) {
  return { id: p.id, name: p.name, description: p.description, priceCents: p.priceCents, emoji: p.emoji };
}
export type PublicProduct = ReturnType<typeof publicProduct>;
