"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, PartyPopper, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { brlFmt, cn } from "@/lib/utils";
import type { PublicOrder } from "@/lib/public";

const STATUS: Record<string, { label: string; tone: "warning" | "success" | "muted" }> = {
  PENDING: { label: "Aguardando pagamento", tone: "warning" },
  PAID: { label: "Pago", tone: "success" },
  EXPIRED: { label: "Expirado", tone: "muted" },
  CANCELLED: { label: "Cancelado", tone: "muted" },
  REFUNDED: { label: "Reembolsado", tone: "muted" },
};

/** QR Code + copia-e-cola + status ao vivo (polling) + botão de simular no Modo Teste. */
export function PixCard({ initial, compact = false, allowSimulate = true }: { initial: PublicOrder; compact?: boolean; allowSimulate?: boolean }) {
  const [order, setOrder] = useState(initial);
  const [copied, setCopied] = useState<"pix" | "boleto" | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const r = await fetch(`/api/orders/${order.id}`, { cache: "no-store" });
    if (r.ok) setOrder(await r.json());
  }, [order.id]);

  useEffect(() => {
    if (order.status !== "PENDING") return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [order.status, refresh]);

  async function copy(what: "pix" | "boleto") {
    const text = what === "pix" ? order.brCode : order.boletoLine;
    if (!text) return;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  }

  async function simulate() {
    setSimulating(true);
    setError(null);
    const r = await fetch(`/api/orders/${order.id}/simular`, { method: "POST" });
    const j = await r.json();
    if (r.ok) setOrder(j);
    else setError(j.error ?? "Falhou");
    setSimulating(false);
  }

  const st = STATUS[order.status] ?? STATUS.PENDING;
  const paid = order.status === "PAID";
  const simulated = order.provider === "simulado";
  const boleto = order.paymentMethod === "BOLETO";

  return (
    <Card className={cn("animate-pop overflow-hidden", compact ? "p-4" : "p-6", paid && "border-emerald-400/40")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">
            Pedido #{order.code} · {order.store.name}
          </p>
          <p className={cn("font-bold tracking-tight", compact ? "text-2xl" : "text-4xl")}>{brlFmt(order.totalCents)}</p>
          {order.customerName && <p className="text-sm text-muted-foreground">para {order.customerName}</p>}
        </div>
        <Badge tone={st.tone} data-testid="order-status">
          {order.status === "PENDING" && <Loader2 className="h-3 w-3 animate-spin" />}
          {st.label}
        </Badge>
      </div>

      {paid ? (
        <div className="paid-pulse mt-5 flex flex-col items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-6 text-center">
          <PartyPopper className="h-10 w-10 text-emerald-300" />
          <p className="text-lg font-semibold text-emerald-200">Pagamento confirmado!</p>
          <p className="text-sm text-muted-foreground">
            {simulated ? "Confirmado pelo evento simulado (mesmo formato do webhook)." : `${boleto ? "Boleto" : "Pix"} confirmado pelo webhook da Maria Pay.`}
          </p>
          {order.receiptUrl && (
            <a className="text-sm text-violet-300 underline" href={order.receiptUrl} target="_blank" rel="noreferrer">
              Ver comprovante
            </a>
          )}
        </div>
      ) : (
        <div className={cn("mt-5 grid gap-5", !compact && "sm:grid-cols-[220px_1fr]")}>
          {order.brCodeBase64 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={order.brCodeBase64}
              alt="QR Code Pix"
              className={cn("mx-auto rounded-xl bg-white p-2", compact ? "h-40 w-40" : "h-52 w-52")}
            />
          )}
          <div className="flex min-w-0 flex-col gap-3">
            {boleto && order.boletoLine && (
              <>
                <p className="text-sm text-muted-foreground">Boleto via Maria Pay. Pague pela linha digitável no app do banco ou na lotérica:</p>
                <div className="break-all rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-violet-100/90" data-testid="boleto-line">
                  {order.boletoLine}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => copy("boleto")}>
                    {copied === "boleto" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied === "boleto" ? "Copiado!" : "Copiar linha digitável"}
                  </Button>
                  {order.boletoUrl && (
                    <a href={order.boletoUrl} target="_blank" rel="noreferrer">
                      <Button variant="ghost">
                        <ExternalLink className="h-4 w-4" /> Abrir boleto
                      </Button>
                    </a>
                  )}
                </div>
              </>
            )}
            <p className="text-sm text-muted-foreground">
              {boleto ? "Ou pague o mesmo boleto por Pix, lendo o QR Code ou colando o código:" : "Pix via Maria Pay. Abra o app do banco, escolha Pix e leia o QR Code ou cole o código:"}
            </p>
            <div className="break-all rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-violet-100/90">
              {order.brCode}
            </div>
            <Button variant="outline" onClick={() => copy("pix")}>
              {copied === "pix" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === "pix" ? "Copiado!" : "Copiar Pix copia-e-cola"}
            </Button>
            {allowSimulate && order.devMode && order.status === "PENDING" && (
              <Button onClick={simulate} disabled={simulating} data-testid="simulate">
                {simulating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                Simular pagamento ({simulated ? "demo" : "Modo Teste"})
              </Button>
            )}
            {error && <p className="text-xs text-red-300">{error}</p>}
          </div>
        </div>
      )}
      {simulated && !paid && (
        <p className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-2 text-[11px] text-amber-200">
          Modo simulado: este QR Code é de demonstração (chave Pix aleatória). Não pague. Com a chave da Maria Pay, o
          QR vem da API de pagamentos.
        </p>
      )}
    </Card>
  );
}
