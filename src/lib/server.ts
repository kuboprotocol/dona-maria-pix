import { cookies } from "next/headers";
import * as repo from "./repo";
import { llmConfigured } from "./agent/llm";
import { paymentMode } from "./payments/service";

export const DEMO_SLUG = "doces-da-dona-maria";

type G = typeof globalThis & { __demoSeed?: Promise<void> };
const g = globalThis as G;

/** Cria a loja de demonstração (aberta para o júri) se ela ainda não existir. */
export function ensureDemoStore(): Promise<void> {
  if (!g.__demoSeed) {
    g.__demoSeed = (async () => {
      if (await repo.getStoreBySlug(DEMO_SLUG)) return;
      const { store } = await repo.createStore({
        slug: DEMO_SLUG,
        name: "Doces da Dona Maria",
        ownerName: "Maria",
        category: "Doces",
        description: "Doces caseiros e marmitas feitos com carinho na zona sul de São Paulo.",
        isDemo: true,
      });
      const items = [
        { name: "Brigadeiro gourmet", priceCents: 350, description: "Chocolate belga, granulado crocante. Unidade." },
        { name: "Bolo de pote de ninho com morango", priceCents: 1200, description: "Camadas de bolo, creme de ninho e morango fresco." },
        { name: "Marmita caseira", priceCents: 2200, description: "Arroz, feijão, carne do dia e salada. Feita no dia." },
        { name: "Caixa com 12 brigadeiros", priceCents: 3800, description: "Perfeita para presentear. Sabores sortidos." },
      ];
      for (const p of items) await repo.addProduct(store.id, p);
    })().catch((e) => {
      g.__demoSeed = undefined;
      throw e;
    });
  }
  return g.__demoSeed;
}

export const ownerCookieName = (slug: string) => `dm_dona_${slug}`;

export async function readOwnerKey(slug: string): Promise<string | undefined> {
  const jar = await cookies();
  return jar.get(ownerCookieName(slug))?.value;
}

export async function canManage(slug: string): Promise<boolean> {
  return repo.isStoreOwner(slug, await readOwnerKey(slug));
}

export function runtimeModes() {
  return {
    payments: paymentMode(),
    brain: llmConfigured() ? ("llm" as const) : ("regras" as const),
    database: process.env.DATABASE_URL ? ("postgres" as const) : ("pglite" as const),
  };
}

/* Limite simples por IP (em memória) para proteger o LLM e a API de Pix na demo pública. */
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = hits.get(key);
  if (!cur || cur.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  cur.n += 1;
  return cur.n <= max;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
