import QRCode from "qrcode";
import { randomUUID } from "node:crypto";
import { AbacatePayClient, AbacatePayError } from "./abacatepay";
import { buildBrCode } from "./brcode";
import type { TransparentEvent } from "./webhook";
import * as repo from "../repo";
import { newId, toPlainAscii } from "../text";
import type { Order, OrderStatus, Store } from "../types";

export type PaymentMode = "abacatepay-sandbox" | "abacatepay-producao" | "simulado";

export function paymentMode(): PaymentMode {
  const key = process.env.ABACATEPAY_API_KEY?.trim();
  if (!key) return "simulado";
  return key.startsWith("abc_dev_") ? "abacatepay-sandbox" : "abacatepay-producao";
}

export function providerName(): Order["provider"] {
  return paymentMode() === "simulado" ? "simulado" : "abacatepay";
}

/** Na demo do hackathon só aceitamos chave do Modo Teste (sem dinheiro real), salvo liberação explícita. */
function client(): AbacatePayClient | null {
  const key = process.env.ABACATEPAY_API_KEY?.trim();
  if (!key) return null;
  if (!key.startsWith("abc_dev_") && process.env.ALLOW_PRODUCTION_PAYMENTS !== "true") {
    throw new Error("Chave de produção recusada: use uma chave do Modo Teste (abc_dev_) ou defina ALLOW_PRODUCTION_PAYMENTS=true.");
  }
  return new AbacatePayClient(key);
}

const MAP_STATUS: Record<string, OrderStatus> = {
  PAID: "PAID",
  APPROVED: "PAID",
  REDEEMED: "PAID",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
  FAILED: "CANCELLED",
  REFUNDED: "REFUNDED",
};

/** Gera a cobrança Pix do pedido (AbacatePay se houver chave; senão, simulada) e grava no pedido. */
export async function createPixForOrder(order: Order, store: Store): Promise<Order> {
  const description = toPlainAscii(`Pedido ${order.code} - ${store.name}`, 120);
  const c = client();
  if (c) {
    const charge = await c.createPix({
      amountCents: order.totalCents,
      description,
      externalId: order.id,
      expiresInSeconds: 3600,
      metadata: { orderId: order.id, storeSlug: store.slug },
    });
    return repo.attachCharge(order.id, {
      chargeId: charge.id,
      brCode: charge.brCode,
      brCodeBase64: charge.brCodeBase64,
      expiresAt: charge.expiresAt ?? null,
      devMode: Boolean(charge.devMode),
    });
  }
  // Modo simulado: BR Code no padrão do Banco Central com uma chave aleatória (não registrada em banco nenhum),
  // só para a demonstração funcionar sem a chave da AbacatePay. A interface avisa para não pagar.
  const chargeId = newId("sim_pix_char");
  const brCode = buildBrCode({
    pixKey: randomUUID(),
    amountCents: order.totalCents,
    merchantName: store.name,
    merchantCity: "SAO PAULO",
    txid: `SIM${order.code}${chargeId.slice(-8)}`,
    info: "DEMO SIMULADA - NAO PAGUE",
  });
  const brCodeBase64 = await QRCode.toDataURL(brCode, { margin: 1, width: 360, errorCorrectionLevel: "M" });
  return repo.attachCharge(order.id, {
    chargeId,
    brCode,
    brCodeBase64,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    devMode: true,
  });
}

export type ApplyResult =
  | { handled: true; orderId: string; status: OrderStatus }
  | { handled: false; reason: string; orderId?: string };

/** Aplica um evento transparent.* (vindo do webhook real ou da simulação local). Idempotente. */
export async function applyTransparentEvent(evt: TransparentEvent, source: "abacatepay" | "simulado"): Promise<ApplyResult> {
  const fresh = await repo.recordWebhookEvent(evt.id, evt.event, source, evt);
  if (!fresh) return { handled: false, reason: "evento repetido" };
  const t = evt.data.transparent;
  if (!t) return { handled: false, reason: "evento sem cobrança" };
  const order =
    (await repo.getOrderByCharge(t.id)) ??
    (typeof t.metadata?.orderId === "string" ? await repo.getOrder(t.metadata.orderId) : null) ??
    (t.externalId ? await repo.getOrder(t.externalId) : null);
  if (!order) return { handled: false, reason: "pedido não encontrado" };
  if (t.amount !== order.totalCents) return { handled: false, reason: "valor diferente do pedido", orderId: order.id };

  if (evt.event === "transparent.completed") {
    const changed = await repo.setOrderStatus(order.id, "PAID", { receiptUrl: t.receiptUrl ?? null });
    return changed ? { handled: true, orderId: order.id, status: "PAID" } : { handled: false, reason: "pedido já atualizado", orderId: order.id };
  }
  if (evt.event === "transparent.refunded") {
    const changed = await repo.setOrderStatus(order.id, "REFUNDED");
    return changed ? { handled: true, orderId: order.id, status: "REFUNDED" } : { handled: false, reason: "pedido já atualizado", orderId: order.id };
  }
  return { handled: false, reason: `evento ${evt.event} ignorado`, orderId: order.id };
}

/** Consulta o status na AbacatePay (plano B caso o webhook atrase) e expira QR vencido. */
export async function refreshOrderStatus(order: Order): Promise<Order> {
  if (order.status !== "PENDING") return order;
  if (order.expiresAt && Date.parse(order.expiresAt) < Date.now()) {
    await repo.setOrderStatus(order.id, "EXPIRED");
    return (await repo.getOrder(order.id))!;
  }
  if (order.provider !== "abacatepay" || !order.providerChargeId) return order;
  const c = client();
  if (!c) return order;
  try {
    const s = await c.checkPix(order.providerChargeId);
    const mapped = MAP_STATUS[s.status];
    if (mapped) await repo.setOrderStatus(order.id, mapped);
  } catch (err) {
    if (!(err instanceof AbacatePayError)) throw err;
  }
  return (await repo.getOrder(order.id))!;
}

/** Botão "Simular pagamento": só existe no Modo Teste da AbacatePay ou no modo simulado. */
export async function simulatePayment(order: Order): Promise<Order> {
  if (order.status !== "PENDING") return order;
  if (order.provider === "abacatepay") {
    const c = client();
    if (!c || !c.isDevKey || !order.providerChargeId) throw new Error("Simulação só existe no Modo Teste da AbacatePay.");
    const paid = await c.simulatePayment(order.providerChargeId); // a AbacatePay dispara o webhook transparent.completed
    if (MAP_STATUS[paid.status] === "PAID") {
      await repo.setOrderStatus(order.id, "PAID", { receiptUrl: paid.receiptUrl ?? null });
    }
    return (await repo.getOrder(order.id))!;
  }
  // Simulado: monta o MESMO formato de evento que a AbacatePay envia e passa pelo mesmo caminho do webhook.
  await applyTransparentEvent(
    {
      id: newId("log_sim"),
      event: "transparent.completed",
      apiVersion: 2,
      devMode: true,
      data: {
        transparent: {
          id: order.providerChargeId!,
          externalId: order.id,
          amount: order.totalCents,
          status: "PAID",
          receiptUrl: null,
          metadata: { orderId: order.id },
        },
      },
    },
    "simulado",
  );
  return (await repo.getOrder(order.id))!;
}
