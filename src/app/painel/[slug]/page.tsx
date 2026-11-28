import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Dashboard } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import * as repo from "@/lib/repo";
import { canManage, ensureDemoStore, runtimeModes } from "@/lib/server";
import { publicOrder, publicProduct } from "@/lib/public";

export const dynamic = "force-dynamic";

export default async function PainelLoja({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureDemoStore();
  const store = await repo.getStoreBySlug(slug);
  if (!store) notFound();
  const modes = runtimeModes();

  if (!(await canManage(slug))) {
    return (
      <main className="min-h-screen">
        <Header modes={modes} />
        <Card className="mx-auto mt-16 max-w-md p-6 text-center">
          <p className="font-semibold">Este painel é só da dona da loja.</p>
          <p className="mt-1 text-sm text-muted-foreground">Abra pelo mesmo navegador em que a loja foi criada, ou crie a sua.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href={`/loja/${slug}`}>
              <Button variant="outline">Ver loja pública</Button>
            </Link>
            <Link href="/painel">
              <Button>Criar minha loja</Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  const [products, orders, summary, chat] = await Promise.all([
    repo.listProducts(store.id),
    repo.listOrders(store.id, 50),
    repo.salesSummary(store.id),
    repo.listChatMessages(store.id, 40),
  ]);

  return (
    <main className="min-h-screen">
      <Header modes={modes} />
      <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <div className="mb-4">
          <p className="text-xs text-muted-foreground">Painel da dona{store.isDemo ? " · loja de demonstração aberta ao júri" : ""}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{store.name}</h1>
        </div>
        <Dashboard
          slug={slug}
          initial={{
            store: { name: store.name, slug: store.slug, ownerName: store.ownerName, isDemo: store.isDemo },
            products: products.map(publicProduct),
            orders: orders.map((o) => publicOrder(o, store)),
            summary,
            chat,
          }}
        />
      </section>
    </main>
  );
}
