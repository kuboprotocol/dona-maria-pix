"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Package, Receipt, Store as StoreIcon, Wallet } from "lucide-react";
import { Chat, type ChatMsg } from "@/components/chat";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { brlFmt, cn, timeAgo } from "@/lib/utils";
import type { PublicOrder, PublicProduct } from "@/lib/public";
import type { SalesSummary } from "@/lib/repo";

interface PanelData {
  store: { name: string; slug: string; ownerName: string | null; isDemo: boolean };
  products: PublicProduct[];
  orders: PublicOrder[];
  summary: SalesSummary;
  chat: ChatMsg[];
}

const SUGGESTIONS = [
  "Adiciona coxinha por R$ 6,50",
  "Muda o preço do brigadeiro para 4 reais",
  "Gera um Pix de 25 reais pra Joana",
  "Quanto eu já recebi?",
  "Qual o link da minha loja?",
];

export function Dashboard({ slug, initial }: { slug: string; initial: PanelData }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<"pedidos" | "catalogo">("pedidos");

  const load = useCallback(async () => {
    const r = await fetch(`/api/stores/${slug}`, { cache: "no-store" });
    if (r.ok) setData(await r.json());
  }, [slug]);

  useEffect(() => {
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  const s = data.summary;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,440px)_1fr]">
      <Card className="flex h-[78vh] min-h-[520px] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Conversa com a Vertal</p>
            <p className="text-xs text-muted-foreground">Fale como no WhatsApp: eu atualizo a loja e gero o Pix.</p>
          </div>
        </div>
        <Chat slug={slug} initial={data.chat} suggestions={SUGGESTIONS} onChange={load} />
      </Card>

      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat icon={<Wallet className="h-4 w-4" />} label="Recebido" value={brlFmt(s.paidCents)} accent testid="stat-paid" />
          <Stat icon={<Receipt className="h-4 w-4" />} label="Hoje" value={brlFmt(s.todayPaidCents)} />
          <Stat icon={<Package className="h-4 w-4" />} label="Pedidos pagos" value={String(s.paidCount)} />
          <Stat icon={<Receipt className="h-4 w-4" />} label={`Aguardando (${s.pendingCount})`} value={brlFmt(s.pendingCents)} />
        </div>

        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-xl bg-black/30 p-1">
              {(["pedidos", "catalogo"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition",
                    tab === t ? "bg-primary/25 text-white" : "text-muted-foreground hover:text-white",
                  )}
                >
                  {t === "pedidos" ? `Pedidos (${data.orders.length})` : `Catálogo (${data.products.length})`}
                </button>
              ))}
            </div>
            <Link href={`/loja/${slug}`} target="_blank">
              <Button variant="outline" size="sm">
                <StoreIcon className="h-4 w-4" /> Ver loja pública <ExternalLink className="h-3 w-3" />
              </Button>
            </Link>
          </div>

          {tab === "pedidos" ? (
            data.orders.length === 0 ? (
              <Empty text="Nenhum pedido ainda. Abra a loja pública e faça um pedido de teste, ou peça um Pix avulso no chat." />
            ) : (
              <ul className="divide-y divide-white/5" data-testid="orders-list">
                {data.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        #{o.code} · {o.customerName ?? "Cliente"}{" "}
                        <span className="text-muted-foreground">· {o.kind === "avulsa" ? "Pix avulso" : "loja"}</span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {o.items.map((i) => `${i.qty}x ${i.name}`).join(", ")} · {timeAgo(o.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-semibold">{brlFmt(o.totalCents)}</span>
                      <Badge tone={o.status === "PAID" ? "success" : o.status === "PENDING" ? "warning" : "muted"}>
                        {o.status === "PAID" ? "Pago" : o.status === "PENDING" ? "Aguardando" : o.status.toLowerCase()}
                      </Badge>
                      {o.status === "PENDING" && (
                        <Link href={`/pedido/${o.id}`} target="_blank" className="text-xs text-violet-300 underline">
                          Pix
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : data.products.length === 0 ? (
            <Empty text='Catálogo vazio. Diga no chat, por exemplo: "adiciona brigadeiro a 3 reais".' />
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2" data-testid="catalog-list">
              {data.products.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <span className="text-2xl">{p.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.description}</p>
                  </div>
                  <span className="text-sm font-semibold text-violet-200">{brlFmt(p.priceCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, accent, testid }: { icon: React.ReactNode; label: string; value: string; accent?: boolean; testid?: string }) {
  return (
    <Card className={cn("p-4", accent && "border-primary/40 shadow-neon")}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-lg font-bold leading-tight sm:text-xl" data-testid={testid}>
        {value}
      </p>
    </Card>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-muted-foreground">{text}</p>;
}
