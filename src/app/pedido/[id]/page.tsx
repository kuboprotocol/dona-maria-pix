import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { PixCard } from "@/components/pix-card";
import * as repo from "@/lib/repo";
import { publicOrder } from "@/lib/public";
import { refreshOrderStatus } from "@/lib/payments/service";
import { runtimeModes } from "@/lib/server";
import { brlFmt } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function Pedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await repo.getOrder(id);
  if (!order) notFound();
  const store = (await repo.getStoreById(order.storeId))!;
  const fresh = await refreshOrderStatus(order);
  const view = publicOrder(fresh, store);

  return (
    <main className="min-h-screen">
      <Header modes={runtimeModes()} />
      <section className="mx-auto max-w-2xl px-4 pb-12 sm:px-6">
        <Link href={`/loja/${store.slug}`} className="text-sm text-violet-300 underline">
          ← voltar para {store.name}
        </Link>
        <h1 className="mb-4 mt-2 text-2xl font-bold tracking-tight">Pague com Pix</h1>
        <PixCard initial={view} />
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
          <p className="mb-2 font-semibold">Itens</p>
          <ul className="space-y-1 text-muted-foreground">
            {view.items.map((i, k) => (
              <li key={k} className="flex justify-between">
                <span>
                  {i.qty}x {i.name}
                </span>
                <span>{brlFmt(i.qty * i.unitCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
