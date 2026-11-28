import { NextResponse } from "next/server";
import * as repo from "@/lib/repo";
import { canManage, ensureDemoStore } from "@/lib/server";
import { publicOrder, publicProduct } from "@/lib/public";

export const dynamic = "force-dynamic";

/** Dados do painel da dona (catálogo, pedidos, recebimentos e conversa). */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureDemoStore();
  const store = await repo.getStoreBySlug(slug);
  if (!store) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404 });
  if (!(await canManage(slug))) return NextResponse.json({ error: "Acesso só para a dona da loja." }, { status: 403 });
  const [products, orders, summary, chat] = await Promise.all([
    repo.listProducts(store.id),
    repo.listOrders(store.id, 50),
    repo.salesSummary(store.id),
    repo.listChatMessages(store.id, 40),
  ]);
  return NextResponse.json(
    {
      store,
      products: products.map(publicProduct),
      orders: orders.map((o) => publicOrder(o, store)),
      summary,
      chat,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
