"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Minus, Plus, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/card";
import { brlFmt } from "@/lib/utils";
import type { PublicProduct } from "@/lib/public";

export function Storefront({ slug, products }: { slug: string; products: PublicProduct[] }) {
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(() => products.reduce((acc, p) => acc + (cart[p.id] ?? 0) * p.priceCents, 0), [cart, products]);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  const change = (id: string, d: number) =>
    setCart((c) => {
      const n = Math.max(0, Math.min(99, (c[id] ?? 0) + d));
      const next = { ...c, [id]: n };
      if (!n) delete next[id];
      return next;
    });

  async function checkout() {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        customerName: name,
        customerPhone: phone || null,
        items: Object.entries(cart).map(([productId, qty]) => ({ productId, qty })),
      }),
    });
    const j = await r.json();
    if (r.ok) router.push(`/pedido/${j.id}`);
    else {
      setError(j.error ?? "Não deu certo");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <ul className="grid gap-3 sm:grid-cols-2" data-testid="products">
        {products.map((p) => (
          <li key={p.id}>
            <Card className="flex h-full flex-col gap-3 p-4 transition hover:border-primary/40">
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-fuchsia-500/20 text-3xl">
                  {p.emoji}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold leading-tight">{p.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between">
                <span className="text-lg font-bold text-violet-200">{brlFmt(p.priceCents)}</span>
                {cart[p.id] ? (
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => change(p.id, -1)} aria-label="Menos">
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="w-5 text-center text-sm font-semibold">{cart[p.id]}</span>
                    <Button size="icon" className="h-8 w-8" onClick={() => change(p.id, 1)} aria-label="Mais">
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" onClick={() => change(p.id, 1)} data-testid="add-to-cart">
                    <Plus className="h-3 w-3" /> Adicionar
                  </Button>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Card className="h-fit space-y-4 p-5 lg:sticky lg:top-6">
        <p className="flex items-center gap-2 font-semibold">
          <ShoppingBag className="h-4 w-4" /> Seu pedido {count > 0 && <span className="text-muted-foreground">({count})</span>}
        </p>
        {count === 0 ? (
          <p className="text-sm text-muted-foreground">Escolha os produtos ao lado.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {products
              .filter((p) => cart[p.id])
              .map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {cart[p.id]}x {p.name}
                  </span>
                  <span>{brlFmt(cart[p.id] * p.priceCents)}</span>
                </li>
              ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-white/10 pt-3">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-2xl font-bold" data-testid="cart-total">
            {brlFmt(total)}
          </span>
        </div>
        <Input placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} data-testid="customer-name" />
        <Input placeholder="WhatsApp (opcional)" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        <Button className="w-full" size="lg" disabled={!count || name.trim().length < 2 || busy} onClick={checkout} data-testid="checkout">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Pagar com Pix
        </Button>
        {error && <p className="text-xs text-red-300">{error}</p>}
      </Card>
    </div>
  );
}
