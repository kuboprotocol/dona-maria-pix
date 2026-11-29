import { Badge } from "@/components/ui/card";

export interface Modes {
  payments: "mariapay-teste" | "mariapay-producao" | "simulado";
  brain: "llm" | "regras";
  database: "postgres" | "pglite";
}

/** Deixa claro, sempre, em que modo a demo está rodando. */
export function ModeBadges({ modes }: { modes: Modes }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {modes.payments === "simulado" ? (
        <Badge tone="warning" title="Sem chave da Maria Pay: QR Code de demonstração, sem dinheiro real">
          ● Pix SIMULADO (sem chave Maria Pay)
        </Badge>
      ) : modes.payments === "mariapay-teste" ? (
        <Badge tone="success" title="Cobranças reais da API Maria Pay com chave de teste (nenhum dinheiro real entra)">
          ● Maria Pay · Modo Teste
        </Badge>
      ) : (
        <Badge tone="default">● Maria Pay · produção</Badge>
      )}
      <Badge tone="muted" title={modes.brain === "llm" ? "LLM (Cerebras) com validação" : "Parser de regras pt-BR (sem LLM)"}>
        Agente: {modes.brain === "llm" ? "IA (LLM)" : "regras pt-BR"}
      </Badge>
    </div>
  );
}
