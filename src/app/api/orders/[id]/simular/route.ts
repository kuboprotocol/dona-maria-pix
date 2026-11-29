import { NextResponse } from "next/server";
import * as repo from "@/lib/repo";
import { paymentMode, simulatePayment } from "@/lib/payments/service";
import { publicOrder } from "@/lib/public";
import { clientIp, rateLimit } from "@/lib/server";

export const dynamic = "force-dynamic";

/** "Simular pagamento": existe só com a chave de teste da Maria Pay ou no modo simulado (nunca em produção). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (paymentMode() === "mariapay-producao") {
    return NextResponse.json({ error: "Simulação desativada em produção." }, { status: 403 });
  }
  if (!rateLimit(`sim:${clientIp(req)}`, 20)) return NextResponse.json({ error: "Calma! Tente em um minuto." }, { status: 429 });
  const { id } = await params;
  const order = await repo.getOrder(id);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  try {
    const paid = await simulatePayment(order);
    const store = await repo.getStoreById(order.storeId);
    return NextResponse.json(publicOrder(paid, store!));
  } catch (err) {
    console.error("[api/simular]", err);
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
