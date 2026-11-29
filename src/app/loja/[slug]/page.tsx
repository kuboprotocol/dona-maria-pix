import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Storefront } from "@/components/storefront";
import * as repo from "@/lib/repo";
import { ensureDemoStore, runtimeModes } from "@/lib/server";
import { publicProduct } from "@/lib/public";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const store = await repo.getStoreBySlug(slug);
  return { title: store ? `${store.name} · peça e pague com Pix` : "Loja não encontrada" };
}

export default async function Loja({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureDemoStore();
  const store = await repo.getStoreBySlug(slug);
  if (!store) notFound();
  const products = (await repo.listProducts(store.id)).map(publicProduct);

  return (
    <main className="min-h-screen">
      <Header modes={runtimeModes()} />
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-widest text-violet-300">{store.category ?? "Loja"}</p>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl" data-testid="store-name">
            {store.name}
          </h1>
          {store.description && <p className="mt-1 max-w-2xl text-muted-foreground">{store.description}</p>}
          <p className="mt-2 text-sm text-muted-foreground">Escolha, informe seu nome e pague com Pix. A confirmação é automática.</p>
        </div>
        {products.length ? (
          <Storefront slug={slug} products={products} boleto={runtimeModes().payments !== "simulado"} />
        ) : (
          <p className="text-muted-foreground">Esta loja ainda não tem produtos.</p>
        )}
      </section>
    </main>
  );
}
