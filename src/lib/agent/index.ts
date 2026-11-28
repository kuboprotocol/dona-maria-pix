import { planWithLLM, llmConfigured } from "./llm";
import { planWithRules, norm, HELP, describeProduct } from "./rules";
import type { Action, AgentPlan, CatalogItem } from "./schema";
import * as repo from "../repo";
import { formatBRL } from "../money";
import { createPixForOrder, providerName } from "../payments/service";
import type { Order, Product, Store } from "../types";

export type Brain = "llm" | "regras";

export interface AgentResult {
  reply: string;
  brain: Brain;
  store: Store | null;
  ownerKey?: string;
  createdStore: boolean;
  charge?: Order;
  executed: Action["type"][];
}

function publicUrl(slug: string) {
  const base = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  return `${base}/loja/${slug}`;
}

function withDescription<T extends { name: string; description?: string | null }>(p: T): T {
  return { ...p, description: p.description?.trim() || describeProduct(p.name) };
}

function matchProduct(name: string, products: Product[]): Product | null {
  const n = norm(name);
  return (
    products.find((p) => norm(p.name) === n) ??
    products.find((p) => norm(p.name).includes(n) || n.includes(norm(p.name))) ??
    null
  );
}

async function plan(message: string, store: Store | null, catalog: CatalogItem[] | null): Promise<{ plan: AgentPlan; brain: Brain }> {
  if (llmConfigured()) {
    try {
      const history = store ? await repo.listChatMessages(store.id, 8) : [];
      const p = await planWithLLM(message, { storeName: store?.name ?? null, catalog, history });
      return { plan: p, brain: "llm" };
    } catch (err) {
      console.warn("[agente] LLM falhou, usando regras:", (err as Error).message);
    }
  }
  return { plan: planWithRules(message, catalog), brain: "regras" };
}

/**
 * Recebe a mensagem da dona do negócio, pede um plano (LLM ou regras),
 * valida e EXECUTA as ações com segurança, e devolve uma resposta em linguagem natural.
 */
export async function handleOwnerMessage(message: string, current: Store | null): Promise<AgentResult> {
  let store = current;
  let products = store ? await repo.listProducts(store.id) : [];
  const catalog = store ? products.map((p) => ({ name: p.name, priceCents: p.priceCents })) : null;
  const { plan: p, brain } = await plan(message, store, catalog);

  const lines: string[] = [];
  const executed: Action["type"][] = [];
  let ownerKey: string | undefined;
  let createdStore = false;
  let charge: Order | undefined;

  for (const action of p.actions) {
    switch (action.type) {
      case "create_store": {
        if (store) {
          // Loja já existe: trata como inclusão de produtos.
          for (const prod of action.products) {
            if (!matchProduct(prod.name, products)) products.push(await repo.addProduct(store.id, withDescription(prod)));
          }
          break;
        }
        const created = await repo.createStore({
          name: action.name,
          ownerName: action.ownerName,
          category: action.category,
          description: action.description,
        });
        store = created.store;
        ownerKey = created.ownerKey;
        createdStore = true;
        for (const prod of action.products) products.push(await repo.addProduct(store.id, withDescription(prod)));
        lines.push(
          `Prontinho! Criei a loja **${store.name}** com ${products.length} ${products.length === 1 ? "produto" : "produtos"}:`,
          ...products.map((x) => `• ${x.emoji ?? ""} ${x.name} — ${formatBRL(x.priceCents)}`),
          `Seu link para mandar no WhatsApp: ${publicUrl(store.slug)}`,
          "Cada pedido gera um Pix com QR Code e copia-e-cola, e eu aviso aqui quando for pago.",
        );
        break;
      }
      case "add_products": {
        if (!store) break;
        const added: Product[] = [];
        for (const prod of action.products) {
          const exists = matchProduct(prod.name, products);
          if (exists) {
            const up = await repo.updateProduct(exists.id, { priceCents: prod.priceCents, active: true });
            if (up) added.push(up);
          } else {
            const np = await repo.addProduct(store.id, withDescription(prod));
            products.push(np);
            added.push(np);
          }
        }
        if (added.length) lines.push(`Adicionei: ${added.map((x) => `${x.name} (${formatBRL(x.priceCents)})`).join(", ")}.`);
        break;
      }
      case "update_product": {
        if (!store) break;
        const target = matchProduct(action.name, products);
        if (!target) {
          lines.push(`Não achei "${action.name}" no catálogo.`);
          break;
        }
        const up = await repo.updateProduct(target.id, {
          priceCents: action.priceCents ?? undefined,
          description: action.description ?? undefined,
        });
        if (up) {
          products = products.map((x) => (x.id === up.id ? up : x));
          lines.push(
            action.priceCents
              ? `Atualizei: ${up.name} agora custa ${formatBRL(up.priceCents)}.`
              : `Atualizei a descrição de ${up.name}.`,
          );
        }
        break;
      }
      case "remove_product": {
        if (!store) break;
        const target = matchProduct(action.name, products);
        if (!target) {
          lines.push(`Não achei "${action.name}" no catálogo.`);
          break;
        }
        await repo.updateProduct(target.id, { active: false });
        products = products.filter((x) => x.id !== target.id);
        lines.push(`Tirei ${target.name} da loja.`);
        break;
      }
      case "update_store": {
        if (!store) break;
        const up = await repo.updateStore(store.id, {
          name: action.name ?? undefined,
          description: action.description ?? undefined,
          whatsapp: action.whatsapp ?? undefined,
        });
        if (up) {
          store = up;
          lines.push(action.whatsapp ? "Salvei seu WhatsApp na loja." : `Feito! A loja agora se chama ${up.name}.`);
        }
        break;
      }
      case "create_charge": {
        if (!store) break;
        const order = await repo.createOrder({
          storeId: store.id,
          kind: "avulsa",
          customerName: action.customerName ?? null,
          items: [{ productId: null, name: action.description || "Cobrança avulsa", qty: 1, unitCents: action.amountCents }],
          totalCents: action.amountCents,
          provider: providerName(),
        });
        charge = await createPixForOrder(order, store);
        lines.push(
          `Gerei um Pix de ${formatBRL(charge.totalCents)}${charge.customerName ? ` para ${charge.customerName}` : ""} (pedido #${charge.code}). O QR Code e o copia-e-cola estão logo abaixo; é só encaminhar.`,
        );
        break;
      }
      case "sales_summary": {
        if (!store) break;
        const s = await repo.salesSummary(store.id);
        lines.push(
          `Você já recebeu ${formatBRL(s.paidCents)} em ${s.paidCount} ${s.paidCount === 1 ? "pedido pago" : "pedidos pagos"} (hoje: ${formatBRL(s.todayPaidCents)}).` +
            (s.pendingCount ? ` Tem ${s.pendingCount} aguardando pagamento (${formatBRL(s.pendingCents)}).` : ""),
        );
        break;
      }
      case "share_link": {
        if (!store) break;
        lines.push(`O link da sua loja é ${publicUrl(store.slug)} — pode mandar no WhatsApp e no Instagram.`);
        break;
      }
    }
    executed.push(action.type);
  }

  // A resposta do LLM é só a "cortesia"; o que foi feito de verdade vem do executor (sem alucinação).
  const courtesy = brain === "llm" && !createdStore ? p.reply : executed.length ? "" : p.reply;
  const reply = [courtesy, ...lines].filter(Boolean).join("\n") || HELP;

  if (store) {
    await repo.addChatMessage(store.id, "user", message);
    await repo.addChatMessage(store.id, "assistant", reply);
  }
  return { reply, brain, store, ownerKey, createdStore, charge, executed };
}
