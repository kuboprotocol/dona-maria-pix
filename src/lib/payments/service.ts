import QRCode from "qrcode";
import { randomUUID } from "node:crypto";
import { MariaPayClient, MariaPayError, MIN_BOLETO_CENTS, validTaxId } from "./mariapay";
import { buildBrCode } from "./brcode";
import { chargeOf, PAID_EVENTS, REFUND_EVENTS, type TransparentEvent } from "./webhook";
import * as repo from "../repo";
import { newId, toPlainAscii } from "../text";
import type { Order, OrderStatus, Store } from "../types";

export type PaymentMode = "mariapay-teste" | "mariapay-producao" | "simulado";

function apiKey(): string | undefined {
  return process.env.MARIAPAY_API_KEY?.trim() || undefined;
}

export function paymentMode(): PaymentMode {
  const key = apiKey();
  if (!key) return "simulado";
  return key.startsWith("sp_test_") ? "mariapay-teste" : "mariapay-producao";
}

export function providerName(): Order["provider"] {
  return paymentMode() === "simulado" ? "simulado" : "mariapay";
}

/** Boleto só existe com a Maria Pay conectada (o modo simulado é só Pix). */
export function boletoAvailable(): boolean {
  return paymentMode() !== "simulado";
}

/** Na demo do hackathon só aceitamos chave de teste (sp_test_, sem dinheiro real), salvo liberação explícita. */
function client(): MariaPayClient | null {
  const key = apiKey();
  if (!key) return null;
  if (!key.startsWith("sp_test_") && process.env.ALLOW_PRODUCTION_PAYMENTS !== "true") {
    throw new Error("Chave de produção recusada: use uma chave de teste da Maria Pay (sp_test_) ou defina ALLOW_PRODUCTION_PAYMENTS=true.");
  }
  return new MariaPayClient(key, process.env.MARIAPAY_BASE_URL);
}

/** Datas vindas da API viram ISO; qualquer coisa estranha vira null (nunca quebra o pedido). */
function isoOrNull(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

const MAP_STATUS: Record<string, OrderStatus> = {
  PAID: "PAID",
  COMPLETED: "PAID",
  APPROVED: "PAID",
  REDEEMED: "PAID",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
  FAILED: "CANCELLED",
  REFUNDED: "REFUNDED",
};

/** Gera a cobrança Pix do pedido (Maria Pay se houver chave; senão, simulada) e grava no pedido. */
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
      expiresAt: isoOrNull(charge.expiresAt),
      devMode: Boolean(charge.devMode),
    });
  }
  // Modo simulado: BR Code no padrão do Banco Central com uma chave aleatória (não registrada em banco nenhum),
  // só para a demonstração funcionar sem a chave da Maria Pay. A interface avisa para não pagar.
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

/** Gera o boleto do pedido pela Maria Pay (exige nome + CPF/CNPJ válido e mínimo de R$ 3,00). */
export async function createBoletoForOrder(order: Order, store: Store, customer: { name: string; taxId: string }): Promise<Order> {
  const c = client();
  if (!c) throw new BoletoError("Boleto precisa da Maria Pay conectada.");
  const taxId = validTaxId(customer.taxId);
  if (!taxId) throw new BoletoError("CPF ou CNPJ inválido.");
  if (order.totalCents < MIN_BOLETO_CENTS) throw new BoletoError("O valor mínimo do boleto é R$ 3,00.");
  const charge = await c.createBoleto({
    amountCents: order.totalCents,
    description: toPlainAscii(`Pedido ${order.code} - ${store.name}`, 120),
    externalId: order.id,
    customer: { name: toPlainAscii(customer.name, 60), taxId },
    metadata: { orderId: order.id, storeSlug: store.slug },
  });
  return repo.attachCharge(order.id, {
    chargeId: charge.id,
    brCode: charge.brCode,
    brCodeBase64: charge.brCodeBase64,
    expiresAt: isoOrNull(charge.expiresAt) ?? (charge.dueDate ? isoOrNull(`${charge.dueDate}T23:59:59-03:00`) : null),
    devMode: Boolean(charge.devMode),
    boletoLine: charge.identificationNumber ?? charge.barCode ?? null,
    boletoUrl: charge.url ?? null,
  });
}

export class BoletoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoletoError";
  }
}

export type ApplyResult =
  | { handled: true; orderId: string; status: OrderStatus }
  | { handled: false; reason: string; orderId?: string };

/** Aplica um evento transparent.* (vindo do webhook real ou da simulação local). Idempotente. */
export async function applyTransparentEvent(evt: TransparentEvent, source: "mariapay" | "simulado"): Promise<ApplyResult> {
  const fresh = await repo.recordWebhookEvent(evt.id, evt.event, source, evt);
  if (!fresh) return { handled: false, reason: "evento repetido" };
  const t = chargeOf(evt);
  if (!t) return { handled: false, reason: "evento sem cobrança" };
  const order =
    (await repo.getOrderByCharge(t.id)) ??
    (typeof t.metadata?.orderId === "string" ? await repo.getOrder(t.metadata.orderId) : null) ??
    (t.externalId ? await repo.getOrder(t.externalId) : null);
  if (!order) return { handled: false, reason: "pedido não encontrado" };
  if (t.amount !== order.totalCents) return { handled: false, reason: "valor diferente do pedido", orderId: order.id };

  if (PAID_EVENTS.has(evt.event)) {
    const changed = await repo.setOrderStatus(order.id, "PAID", { receiptUrl: t.receiptUrl ?? null });
    return changed ? { handled: true, orderId: order.id, status: "PAID" } : { handled: false, reason: "pedido já atualizado", orderId: order.id };
  }
  if (REFUND_EVENTS.has(evt.event)) {
    const changed = await repo.setOrderStatus(order.id, "REFUNDED");
    return changed ? { handled: true, orderId: order.id, status: "REFUNDED" } : { handled: false, reason: "pedido já atualizado", orderId: order.id };
  }
  return { handled: false, reason: `evento ${evt.event} ignorado`, orderId: order.id };
}

/** Consulta o status na Maria Pay (plano B caso o webhook atrase) e expira cobrança vencida. */
export async function refreshOrderStatus(order: Order): Promise<Order> {
  if (order.status !== "PENDING") return order;
  if (order.expiresAt && Date.parse(order.expiresAt) < Date.now()) {
    await repo.setOrderStatus(order.id, "EXPIRED");
    return (await repo.getOrder(order.id))!;
  }
  if (order.provider !== "mariapay" || !order.providerChargeId) return order;
  const c = client();
  if (!c) return order;
  try {
    const s = await c.getCharge(order.providerChargeId);
    const mapped = MAP_STATUS[s.status];
    if (mapped) await repo.setOrderStatus(order.id, mapped, { receiptUrl: s.receiptUrl ?? null });
  } catch (err) {
    if (!(err instanceof MariaPayError)) throw err;
  }
  return (await repo.getOrder(order.id))!;
}

/** Botão "Simular pagamento": só existe com chave de teste da Maria Pay ou no modo simulado. */
export async function simulatePayment(order: Order): Promise<Order> {
  if (order.status !== "PENDING") return order;
  if (order.provider === "abacatepay") throw new Error("Pedido antigo (provedor anterior): não dá para simular.");
  if (order.provider === "mariapay") {
    const c = client();
    if (!c || !c.isTestKey || !order.providerChargeId) throw new Error("Simulação só existe com a chave de teste da Maria Pay.");
    const paid = await c.simulatePayment(order.providerChargeId); // a Maria Pay dispara o webhook de pagamento
    if (MAP_STATUS[paid.status] === "PAID") {
      await repo.setOrderStatus(order.id, "PAID", { receiptUrl: paid.receiptUrl ?? null });
    }
    return (await repo.getOrder(order.id))!;
  }
  // Simulado: monta o MESMO formato de evento que a Maria Pay envia e passa pelo mesmo caminho do webhook.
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
