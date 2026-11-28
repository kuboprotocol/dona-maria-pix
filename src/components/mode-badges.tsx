import { Badge } from "@/components/ui/card";

export interface Modes {
  payments: "abacatepay-sandbox" | "abacatepay-producao" | "simulado";
  brain: "llm" | "regras";
  database: "postgres" | "pglite";
}

/** Deixa claro, sempre, em que modo a demo está rodando. */
export function ModeBadges({ modes }: { modes: Modes }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {modes.payments === "simulado" ? (
        <Badge tone="warning" title="Sem chave da AbacatePay: QR Code de demonstração, sem dinheiro real">
          ● Pix SIMULADO (sem chave AbacatePay)
        </Badge>
      ) : modes.payments === "abacatepay-sandbox" ? (
        <Badge tone="success" title="Cobranças reais da API AbacatePay no Modo Teste">
          ● AbacatePay · Modo Teste
        </Badge>
      ) : (
        <Badge tone="default">● AbacatePay · produção</Badge>
      )}
      <Badge tone="muted" title={modes.brain === "llm" ? "LLM (Cerebras) com validação" : "Parser de regras pt-BR (sem LLM)"}>
        Agente: {modes.brain === "llm" ? "IA (LLM)" : "regras pt-BR"}
      </Badge>
    </div>
  );
}
