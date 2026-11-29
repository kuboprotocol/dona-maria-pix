import { timingSafeEqual } from "node:crypto";
import { getDb } from "./db";
import { emojiFor, newId, slugify } from "./text";
import type { Order, OrderItem, OrderStatus, Product, Store } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

function toStore(r: Row): Store {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    ownerName: r.owner_name ?? null,
    category: r.category ?? null,
    description: r.description ?? null,
    whatsapp: r.whatsapp ?? null,
    isDemo: Boolean(r.is_demo),
    createdAt: iso(r.created_at)!,
  };
}

function toProduct(r: Row): Product {
  return {
    id: r.id,
    storeId: r.store_id,
    name: r.name,
    description: r.description ?? null,
    priceCents: Number(r.price_cents),
    emoji: r.emoji ?? null,
    active: Boolean(r.active),
  };
}

function toOrder(r: Row): Order {
  const items = typeof r.items === "string" ? JSON.parse(r.items) : r.items;
  return {
    id: r.id,
    storeId: r.store_id,
    code: r.code,
    kind: r.kind,
    customerName: r.customer_name ?? null,
    customerPhone: r.customer_phone ?? null,
    items: (items ?? []) as OrderItem[],
    totalCents: Number(r.total_cents),
    status: r.status as OrderStatus,
    provider: r.provider,
    providerChargeId: r.provider_charge_id ?? null,
    paymentMethod: r.payment_method === "BOLETO" ? "BOLETO" : "PIX",
    boletoLine: r.boleto_line ?? null,
    boletoUrl: r.boleto_url ?? null,
    devMode: Boolean(r.dev_mode),
    brCode: r.br_code ?? null,
    brCodeBase64: r.br_code_base64 ?? null,
    receiptUrl: r.receipt_url ?? null,
    expiresAt: iso(r.expires_at),
    paidAt: iso(r.paid_at),
    createdAt: iso(r.created_at)!,
  };
}

/* ---------------------------- Lojas ---------------------------- */

export interface NewStoreInput {
  name: string;
  ownerName?: string | null;
  category?: string | null;
  description?: string | null;
  whatsapp?: string | null;
  isDemo?: boolean;
  slug?: string;
}

export async function createStore(input: NewStoreInput): Promise<{ store: Store; ownerKey: string }> {
  const db = await getDb();
  const base = input.slug ?? slugify(input.name);
  let slug = base;
  for (let i = 2; i < 200; i++) {
    const exists = await db.query("SELECT 1 FROM stores WHERE slug = $1", [slug]);
    if (exists.length === 0) break;
    slug = `${base}-${i}`;
  }
  const ownerKey = newId("dono", 18);
  const rows = await db.query<Row>(
    `INSERT INTO stores (id, slug, name, owner_name, category, description, whatsapp, owner_key, is_demo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      newId("loja"),
      slug,
      input.name.slice(0, 60),
      input.ownerName ?? null,
      input.category ?? null,
      input.description ?? null,
      input.whatsapp ?? null,
      ownerKey,
      Boolean(input.isDemo),
    ],
  );
  return { store: toStore(rows[0]), ownerKey };
}

export async function getStoreBySlug(slug: string): Promise<Store | null> {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT * FROM stores WHERE slug = $1", [slug]);
  return rows[0] ? toStore(rows[0]) : null;
}

export async function getStoreById(id: string): Promise<Store | null> {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT * FROM stores WHERE id = $1", [id]);
  return rows[0] ? toStore(rows[0]) : null;
}

/** Confere a chave de dona da loja. Lojas de demonstração ficam abertas para o júri testar. */
export async function isStoreOwner(slug: string, key: string | undefined | null): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT owner_key, is_demo FROM stores WHERE slug = $1", [slug]);
  if (!rows[0]) return false;
  if (rows[0].is_demo) return true;
  if (!key) return false;
  const a = Buffer.from(String(rows[0].owner_key));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function updateStore(
  storeId: string,
  patch: Partial<Pick<Store, "name" | "description" | "whatsapp" | "category">>,
) {
  const db = await getDb();
  const cur = await getStoreById(storeId);
  if (!cur) return null;
  const rows = await db.query<Row>(
    "UPDATE stores SET name=$2, description=$3, whatsapp=$4, category=$5 WHERE id=$1 RETURNING *",
    [
      storeId,
      patch.name ?? cur.name,
      patch.description ?? cur.description,
      patch.whatsapp ?? cur.whatsapp,
      patch.category ?? cur.category,
    ],
  );
  return toStore(rows[0]);
}

/* --------------------------- Produtos --------------------------- */

export async function listProducts(storeId: string, onlyActive = true): Promise<Product[]> {
  const db = await getDb();
  const rows = await db.query<Row>(
    `SELECT * FROM products WHERE store_id = $1 ${onlyActive ? "AND active" : ""} ORDER BY created_at, name`,
    [storeId],
  );
  return rows.map(toProduct);
}

export async function addProduct(storeId: string, p: { name: string; priceCents: number; description?: string | null }) {
  const db = await getDb();
  const rows = await db.query<Row>(
    `INSERT INTO products (id, store_id, name, description, price_cents, emoji) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [newId("prod"), storeId, p.name.slice(0, 60), p.description?.slice(0, 200) ?? null, p.priceCents, emojiFor(p.name)],
  );
  return toProduct(rows[0]);
}

export async function updateProduct(
  productId: string,
  patch: { priceCents?: number | null; description?: string | null; name?: string; active?: boolean },
) {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT * FROM products WHERE id=$1", [productId]);
  if (!rows[0]) return null;
  const cur = toProduct(rows[0]);
  const out = await db.query<Row>(
    "UPDATE products SET name=$2, description=$3, price_cents=$4, active=$5 WHERE id=$1 RETURNING *",
    [
      productId,
      patch.name ?? cur.name,
      patch.description ?? cur.description,
      patch.priceCents ?? cur.priceCents,
      patch.active ?? cur.active,
    ],
  );
  return toProduct(out[0]);
}

/* ---------------------------- Pedidos ---------------------------- */

export interface NewOrderInput {
  storeId: string;
  kind: "loja" | "avulsa";
  customerName?: string | null;
  customerPhone?: string | null;
  items: OrderItem[];
  totalCents: number;
  provider: Order["provider"];
  paymentMethod?: Order["paymentMethod"];
}

export async function createOrder(input: NewOrderInput): Promise<Order> {
  const db = await getDb();
  const count = await db.query<Row>("SELECT COUNT(*)::int AS n FROM orders WHERE store_id=$1", [input.storeId]);
  const code = String(1000 + Number(count[0]?.n ?? 0) + 1);
  const rows = await db.query<Row>(
    `INSERT INTO orders (id, store_id, code, kind, customer_name, customer_phone, items, total_cents, provider, payment_method)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10) RETURNING *`,
    [
      newId("ped"),
      input.storeId,
      code,
      input.kind,
      input.customerName ?? null,
      input.customerPhone ?? null,
      JSON.stringify(input.items),
      input.totalCents,
      input.provider,
      input.paymentMethod ?? "PIX",
    ],
  );
  return toOrder(rows[0]);
}

export async function attachCharge(
  orderId: string,
  c: {
    chargeId: string;
    brCode: string;
    brCodeBase64: string;
    expiresAt: string | null;
    devMode: boolean;
    boletoLine?: string | null;
    boletoUrl?: string | null;
  },
) {
  const db = await getDb();
  const rows = await db.query<Row>(
    `UPDATE orders SET provider_charge_id=$2, br_code=$3, br_code_base64=$4, expires_at=$5, dev_mode=$6, boleto_line=$7, boleto_url=$8
     WHERE id=$1 RETURNING *`,
    [orderId, c.chargeId, c.brCode, c.brCodeBase64, c.expiresAt, c.devMode, c.boletoLine ?? null, c.boletoUrl ?? null],
  );
  return toOrder(rows[0]);
}

export async function getOrder(id: string): Promise<Order | null> {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT * FROM orders WHERE id=$1", [id]);
  return rows[0] ? toOrder(rows[0]) : null;
}

export async function getOrderByCharge(chargeId: string): Promise<Order | null> {
  const db = await getDb();
  const rows = await db.query<Row>("SELECT * FROM orders WHERE provider_charge_id=$1", [chargeId]);
  return rows[0] ? toOrder(rows[0]) : null;
}

export async function listOrders(storeId: string, limit = 50): Promise<Order[]> {
  const db = await getDb();
  const rows = await db.query<Row>(
    "SELECT * FROM orders WHERE store_id=$1 ORDER BY created_at DESC LIMIT $2",
    [storeId, limit],
  );
  return rows.map(toOrder);
}

/** Muda o status uma única vez (só a partir de PENDING, ou PAID -> REFUNDED). Retorna true se mudou. */
export async function setOrderStatus(orderId: string, status: OrderStatus, extra: { receiptUrl?: string | null } = {}) {
  const db = await getDb();
  const from = status === "REFUNDED" ? ["PENDING", "PAID"] : ["PENDING"];
  const rows = await db.query<Row>(
    `UPDATE orders SET status = $2::text,
       paid_at = CASE WHEN $2::text = 'PAID' THEN NOW() ELSE paid_at END,
       receipt_url = COALESCE($3::text, receipt_url)
     WHERE id = $1 AND status = ANY($4::text[]) RETURNING id`,
    [orderId, status, extra.receiptUrl ?? null, from],
  );
  return rows.length > 0;
}

export interface SalesSummary {
  paidCount: number;
  paidCents: number;
  pendingCount: number;
  pendingCents: number;
  todayPaidCents: number;
}

export async function salesSummary(storeId: string): Promise<SalesSummary> {
  const db = await getDb();
  const rows = await db.query<Row>(
    `SELECT
       COUNT(*) FILTER (WHERE status='PAID')::int AS paid_count,
       COALESCE(SUM(total_cents) FILTER (WHERE status='PAID'),0)::int AS paid_cents,
       COUNT(*) FILTER (WHERE status='PENDING')::int AS pending_count,
       COALESCE(SUM(total_cents) FILTER (WHERE status='PENDING'),0)::int AS pending_cents,
       COALESCE(SUM(total_cents) FILTER (
         WHERE status='PAID' AND (paid_at AT TIME ZONE 'America/Sao_Paulo')::date = (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
       ),0)::int AS today_paid_cents
     FROM orders WHERE store_id=$1`,
    [storeId],
  );
  const r = rows[0] ?? {};
  return {
    paidCount: Number(r.paid_count ?? 0),
    paidCents: Number(r.paid_cents ?? 0),
    pendingCount: Number(r.pending_count ?? 0),
    pendingCents: Number(r.pending_cents ?? 0),
    todayPaidCents: Number(r.today_paid_cents ?? 0),
  };
}

/* --------------------------- Webhooks --------------------------- */

/** Registra o evento; retorna false se ele já tinha chegado antes (idempotência). */
export async function recordWebhookEvent(id: string, event: string, source: string, payload: unknown): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query<Row>(
    "INSERT INTO webhook_events (id, event, source, payload) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id",
    [id, event, source, JSON.stringify(payload)],
  );
  return rows.length > 0;
}

/* ----------------------------- Chat ----------------------------- */

export async function addChatMessage(storeId: string, role: "user" | "assistant", content: string) {
  const db = await getDb();
  await db.query("INSERT INTO chat_messages (id, store_id, role, content) VALUES ($1,$2,$3,$4)", [
    newId("msg"),
    storeId,
    role,
    content.slice(0, 4000),
  ]);
}

export async function listChatMessages(storeId: string, limit = 40) {
  const db = await getDb();
  const rows = await db.query<Row>(
    `SELECT role, content, created_at FROM (
       SELECT * FROM chat_messages WHERE store_id=$1 ORDER BY created_at DESC LIMIT $2
     ) t ORDER BY created_at`,
    [storeId, limit],
  );
  return rows.map((r) => ({ role: r.role as "user" | "assistant", content: String(r.content) }));
}
