import { NextResponse } from "next/server";
import * as repo from "@/lib/repo";
import { refreshOrderStatus } from "@/lib/payments/service";
import { publicOrder } from "@/lib/public";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await repo.getOrder(id);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  const store = await repo.getStoreById(order.storeId);
  const fresh = await refreshOrderStatus(order);
  return NextResponse.json(publicOrder(fresh, store!), { headers: { "Cache-Control": "no-store" } });
}
