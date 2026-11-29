import Link from "next/link";
import { ArrowRight, Bot, MessageCircle, QrCode, Store, Webhook } from "lucide-react";
import { Header } from "@/components/header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DEMO_SLUG, runtimeModes } from "@/lib/server";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: MessageCircle, title: "Conta do seu jeito", text: '"Sou a Maria, vendo brigadeiro a 3 reais e bolo de pote por 12"' },
  { icon: Bot, title: "A IA monta a loja", text: "Catálogo com nome, preço e descrição, e um link público pronto pro WhatsApp." },
  { icon: QrCode, title: "Pix na hora", text: "Cada pedido gera um Pix (ou boleto) via Maria Pay, com QR Code e copia-e-cola." },
  { icon: Webhook, title: "Pago, avisado", text: "O webhook confirma o pagamento e o painel mostra quanto entrou." },
];

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0" />
      <Header modes={runtimeModes()} />
      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-violet-200">
          Hack Brasil 2026 · Trilha Pagamentos & Finanças
        </p>
        <h1 className="max-w-3xl text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
          Sua lojinha e seu Pix, <span className="text-gradient">numa conversa.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
          A Dona Maria vende doces pelo WhatsApp e anota fiado no caderno. Aqui ela só conta o que vende, e um agente de IA cria o catálogo, a página
          da loja e as cobranças Pix e boleto pela Maria Pay, a nossa própria infraestrutura de pagamentos. O pagamento cai, o painel avisa.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/painel">
            <Button size="lg" data-testid="cta-criar">
              Criar minha loja conversando <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href={`/painel/${DEMO_SLUG}`}>
            <Button size="lg" variant="outline">
              Ver painel da Dona Maria
            </Button>
          </Link>
          <Link href={`/loja/${DEMO_SLUG}`}>
            <Button size="lg" variant="ghost">
              <Store className="h-4 w-4" /> Loja de exemplo
            </Button>
          </Link>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Card key={s.title} className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/20 text-violet-200">
                  <s.icon className="h-4 w-4" />
                </span>
                <span className="text-xs text-muted-foreground">Passo {i + 1}</span>
              </div>
              <p className="font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </Card>
          ))}
        </div>

        <Card className="mt-10 grid gap-6 p-6 md:grid-cols-3">
          <div>
            <p className="text-3xl font-black text-gradient">0 formulário</p>
            <p className="text-sm text-muted-foreground">A dona do negócio só conversa. Nada de cadastro de produto campo a campo.</p>
          </div>
          <div>
            <p className="text-3xl font-black text-gradient">Maria Pay</p>
            <p className="text-sm text-muted-foreground">Pix e boleto pela Maria Pay, nossa infraestrutura de pagamentos (Pix R$ 0,99, boleto R$ 3,49, só quando pago). Webhook com secret + HMAC.</p>
          </div>
          <div>
            <p className="text-3xl font-black text-gradient">IA com trava</p>
            <p className="text-sm text-muted-foreground">O modelo só propõe ações; o servidor valida (zod), recalcula preços e executa.</p>
          </div>
        </Card>
      </section>
      <footer className="border-t border-white/5 py-6 text-center text-xs text-muted-foreground">
        Time Vertal · Laércio Borges e Erik Henrique Aguiar · Código aberto (MIT) ·{" "}
        <a className="underline" href="https://github.com/kuboprotocol/dona-maria-pix" target="_blank" rel="noreferrer">
          github.com/kuboprotocol/dona-maria-pix
        </a>
      </footer>
    </main>
  );
}
