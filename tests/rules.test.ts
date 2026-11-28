import { describe, expect, it } from "vitest";
import { extractOwner, extractProducts, extractStoreName, planWithRules } from "@/lib/agent/rules";
import { AgentPlan } from "@/lib/agent/schema";

describe("parser de regras pt-BR (plano B do agente)", () => {
  it("extrai produtos e preços de uma frase coloquial", () => {
    const p = extractProducts("Vendo brigadeiro a R$ 3,50, bolo de pote de ninho por 12 reais e marmita caseira 22 reais");
    expect(p).toEqual([
      { name: "Brigadeiro", priceCents: 350 },
      { name: "Bolo de pote de ninho", priceCents: 1200 },
      { name: "Marmita caseira", priceCents: 2200 },
    ]);
  });

  it("aceita lista em linhas", () => {
    const p = extractProducts("coxinha - 6\npastel de carne: 8,00\ncaldo de cana R$5");
    expect(p.map((x) => [x.name, x.priceCents])).toEqual([
      ["Coxinha", 600],
      ["Pastel de carne", 800],
      ["Caldo de cana", 500],
    ]);
  });

  it("acha dona e nome da loja", () => {
    const t = "Oi! Sou a Maria, minha loja se chama Doces da Maria. Vendo brigadeiro a 3 reais";
    expect(extractOwner(t)).toBe("Maria");
    expect(extractStoreName(t)).toBe("Doces da Maria");
  });

  it("cria loja quando ainda não existe", () => {
    const plan = planWithRules("Sou a Maria, vendo brigadeiro a 3 reais e bolo de pote por 12", null);
    expect(AgentPlan.safeParse(plan).success).toBe(true);
    const a = plan.actions[0];
    expect(a.type).toBe("create_store");
    if (a.type === "create_store") {
      expect(a.name).toBe("Doces da Maria");
      expect(a.products).toHaveLength(2);
    }
  });

  it("pergunta quando não há nada para criar", () => {
    const plan = planWithRules("oi", null);
    expect(plan.actions).toHaveLength(0);
    expect(plan.reply).toMatch(/o que você vende/);
  });

  const catalog = [
    { name: "Brigadeiro gourmet", priceCents: 350 },
    { name: "Bolo de pote de ninho com morango", priceCents: 1200 },
  ];

  it("muda preço de produto existente", () => {
    const plan = planWithRules("muda o preço do brigadeiro para 4 reais", catalog);
    expect(plan.actions).toEqual([{ type: "update_product", name: "Brigadeiro gourmet", priceCents: 400 }]);
  });

  it("adiciona produto novo", () => {
    const plan = planWithRules("adiciona coxinha por R$ 6,50", catalog);
    expect(plan.actions[0]).toMatchObject({ type: "add_products", products: [{ name: "Coxinha", priceCents: 650 }] });
  });

  it("remove produto", () => {
    expect(planWithRules("acabou o bolo de pote, tira da loja", catalog).actions).toEqual([
      { type: "remove_product", name: "Bolo de pote de ninho com morango" },
    ]);
  });

  it("gera Pix avulso com valor e cliente", () => {
    expect(planWithRules("Gera um Pix de 25 reais pra Joana", catalog).actions[0]).toMatchObject({
      type: "create_charge",
      amountCents: 2500,
      customerName: "Joana",
    });
  });

  it("gera Pix somando itens do catálogo", () => {
    expect(planWithRules("cobra 2 brigadeiros e 1 bolo da Ana", catalog).actions[0]).toMatchObject({
      type: "create_charge",
      amountCents: 2 * 350 + 1200,
      customerName: "Ana",
    });
  });

  it("resumo de vendas e link", () => {
    expect(planWithRules("quanto eu já recebi?", catalog).actions).toEqual([{ type: "sales_summary" }]);
    expect(planWithRules("qual o link da minha loja?", catalog).actions).toEqual([{ type: "share_link" }]);
  });
});
