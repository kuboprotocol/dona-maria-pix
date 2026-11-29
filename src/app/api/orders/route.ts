import { NextResponse } from "next/server";
import { z } from "zod";
import * as repo from "@/lib/repo";
import { BoletoError, boletoAvailable, createBoletoForOrder, createPixForOrder, providerName } from "@/lib/payments/service";
import { MIN_BOLETO_CENTS, validTaxId } from "@/lib/payments/mariapay";
import { clientIp, ensureDemoStore, rateLimit } from "@/lib/server";
import { publicOrder } from "@/lib/public";
import { MIN_PIX_CENTS } from "@/lib/money";

export const dynamic = "force-dynamic";

const Body = z.object({
  slug: z.string().trim().min(1).max(60),
  customerName: z.string().trim().min(2).max(60),
  customerPhone: z.string().trim().max(20).optional().nullable(),
  paymentMethod: z.enum(["PIX", "BOLETO"]).optional().default("PIX"),
  /** CPF/CNPJ: só para boleto. Vai direto para a Maria Pay e não é guardado no banco da loja. */
  taxId: z.string().trim().max(20).optional().nullable(),
  items: z
    .array(z.object({ productId: z.string().min(1).max(40), qty: z.number().int().min(1).max(99) }))
    .min(1)
    .max(30),
});

/** Cliente final fecha o carrinho: o total é SEMPRE recalculado no servidor a partir do catálogo. */
export async function POST(req: Request) {
  if (!rateLimit(`orders:${clientIp(req)}`, 15)) {
    return NextResponse.json({ error: "Muitos pedidos em pouco tempo. Espere um minutinho." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido. Confira seu nome e os itens." }, { status: 422 });
  await ensureDemoStore();

  const store = await repo.getStoreBySlug(parsed.data.slug);
  if (!store) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404 });
  const catalog = new Map((await repo.listProducts(store.id)).map((p) => [p.id, p]));

  const items = [];
  let total = 0;
  for (const it of parsed.data.items) {
    const p = catalog.get(it.productId);
    if (!p) return NextResponse.json({ error: "Um dos produtos não está mais disponível." }, { status: 409 });
    items.push({ productId: p.id, name: p.name, qty: it.qty, unitCents: p.priceCents });
    total += p.priceCents * it.qty;
  }
  if (total < MIN_PIX_CENTS) return NextResponse.json({ error: "O valor mínimo do Pix é R$ 1,00." }, { status: 422 });
  const boleto = parsed.data.paymentMethod === "BOLETO";
  if (boleto) {
    if (!boletoAvailable()) return NextResponse.json({ error: "Boleto indisponível agora. Pague com Pix." }, { status: 422 });
    if (total < MIN_BOLETO_CENTS) return NextResponse.json({ error: "O valor mínimo do boleto é R$ 3,00." }, { status: 422 });
    if (!validTaxId(parsed.data.taxId)) return NextResponse.json({ error: "Confira o CPF ou CNPJ para o boleto." }, { status: 422 });
  }

  try {
    const order = await repo.createOrder({
      storeId: store.id,
      kind: "loja",
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone ?? null,
      items,
      totalCents: total,
      provider: providerName(),
      paymentMethod: boleto ? "BOLETO" : "PIX",
    });
    const withCharge = boleto
      ? await createBoletoForOrder(order, store, { name: parsed.data.customerName, taxId: parsed.data.taxId! })
      : await createPixForOrder(order, store);
    return NextResponse.json(publicOrder(withCharge, store), { status: 201 });
  } catch (err) {
    console.error("[api/orders]", err);
    if (err instanceof BoletoError) return NextResponse.json({ error: err.message }, { status: 422 });
    return NextResponse.json(
      { error: boleto ? "Não consegui gerar o boleto agora. Tente de novo em instantes." : "Não consegui gerar o Pix agora. Tente de novo em instantes." },
      { status: 502 },
    );
  }
}
