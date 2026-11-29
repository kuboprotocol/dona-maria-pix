export type PaymentMethod = "PIX" | "BOLETO";
export type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" | "REFUNDED";

export interface Store {
  id: string;
  slug: string;
  name: string;
  ownerName: string | null;
  category: string | null;
  description: string | null;
  whatsapp: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  storeId: string;
  name: string;
  description: string | null;
  priceCents: number;
  emoji: string | null;
  active: boolean;
}

export interface OrderItem {
  productId: string | null;
  name: string;
  qty: number;
  unitCents: number;
}

export interface Order {
  id: string;
  storeId: string;
  code: string;
  kind: "loja" | "avulsa";
  customerName: string | null;
  customerPhone: string | null;
  items: OrderItem[];
  totalCents: number;
  status: OrderStatus;
  /** "abacatepay" só aparece em pedidos antigos, de antes da troca para a Maria Pay. */
  provider: "mariapay" | "abacatepay" | "simulado";
  paymentMethod: PaymentMethod;
  providerChargeId: string | null;
  devMode: boolean;
  brCode: string | null;
  brCodeBase64: string | null;
  receiptUrl: string | null;
  /** Só boleto: linha digitável e página do boleto na Maria Pay. */
  boletoLine: string | null;
  boletoUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
}
