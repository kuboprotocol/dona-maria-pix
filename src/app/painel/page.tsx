import { Header } from "@/components/header";
import { Chat } from "@/components/chat";
import { Card } from "@/components/ui/card";
import { runtimeModes } from "@/lib/server";

export const dynamic = "force-dynamic";

const SUGGESTIONS = [
  "Oi! Sou a Maria, minha loja se chama Doces da Maria. Vendo brigadeiro a R$ 3,50, bolo de pote de ninho por 12 reais e marmita caseira 22 reais",
  "Faço marmitas: marmita fit R$ 24, marmita tradicional R$ 20 e suco natural 7 reais",
  "Sou o João, vendo coxinha 6 reais, pastel de carne 8 reais e caldo de cana 5 reais",
];

export default function NovoPainel() {
  return (
    <main className="min-h-screen">
      <Header modes={runtimeModes()} />
      <section className="mx-auto max-w-3xl px-4 pb-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Vamos montar sua loja</h1>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          Escreva do seu jeito, como mandaria no WhatsApp. Pode usar uma das sugestões abaixo.
        </p>
        <Card className="flex h-[72vh] min-h-[480px] flex-col overflow-hidden">
          <Chat slug={null} suggestions={SUGGESTIONS} />
        </Card>
      </section>
    </main>
  );
}
