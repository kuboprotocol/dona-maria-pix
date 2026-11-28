/**
 * Plano B do agente: um parser determinístico de português coloquial.
 * Roda quando não há chave de LLM ou quando o LLM falha / responde fora do formato.
 * É o que garante que a demo nunca quebra.
 */
import { capitalize } from "../text";
import { MIN_PIX_CENTS, parseBRLToCents } from "../money";
import type { Action, AgentPlan, CatalogItem, ProductSpec } from "./schema";

const NUM = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,6}(?:[.,]\d{1,2})?`;
const UNIT_GUARD = String.raw`(?!\s*(?:un\b|unid|g\b|gr\b|kg\b|ml\b|l\b|cm\b|%|anos?\b|h\b|horas?\b|dias?\b|pessoas?\b|fatias?\b|sabores?\b|tipos?\b|x\b))`;
const PRICE_RE = new RegExp(
  String.raw`r\$\s*(${NUM})|(${NUM})\s*(?:reais|real|conto|pila)\b|(?:\bpor|\bcusta|\bsai|\bfica|\ba|=|:|\s-|–|—)\s*(${NUM})(?![.,]?\d)${UNIT_GUARD}`,
  "gi",
);

export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const LEADING =
  /^(?:e|eu|tamb[eé]m|vendo|vende|fa[cç]o|tenho|temos|trabalho com|ofere[cç]o|o|a|os|as|um|uma|uns|umas|meu|minha|meus|minhas|cada|com|de|do|da|que|[eé]|sai|fica|custa|por|adiciona|adicionar|adicione|inclui|incluir|coloca|colocar|bota|botar|novo|nova|produto|item|tem|agora|mais|\d+\s*x|:|-|–|—|\(|\)|\*|•)\s+/i;
const TRAILING =
  /\s+(?:por|a|custa|sai|fica|cada|[eé]|o|que|de|unidade|un|und|a unidade|cada um|cada uma|-|:|=)$/i;

function cleanName(raw: string): string | null {
  let s = raw.replace(/["“”'`*_]/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 8; i++) {
    const n = s.replace(LEADING, "").replace(TRAILING, "").trim();
    if (n === s) break;
    s = n;
  }
  s = s.replace(/^[-–—:•,]+|[-–—:•,]+$/g, "").trim();
  if (s.length < 2 || s.length > 60) return null;
  if (/\b(loja|lojinha|se chama|meu nome|me chamo|sou a|sou o|pix|cobra)\b/i.test(s)) return null;
  if (!/[a-zà-ú]/i.test(s)) return null;
  return capitalize(s);
}

/** "vendo brigadeiro a R$ 3, bolo de pote por 12 reais e marmita fit 22" -> 3 produtos. */
export function extractProducts(text: string): ProductSpec[] {
  const t = " " + text.replace(/\r/g, "").replace(/\n+/g, " ; ") + " ";
  const out: ProductSpec[] = [];
  let last = 0;
  for (const m of t.matchAll(PRICE_RE)) {
    const raw = m[1] ?? m[2] ?? m[3];
    const cents = raw ? parseBRLToCents(raw) : null;
    const start = m.index ?? 0;
    let chunk = t.slice(last, start);
    last = start + m[0].length;
    chunk = chunk.split(/[;!?]|\.(?!\d)|,(?!\d)|\s+e\s+|\btamb[eé]m\b/i).pop() ?? "";
    const name = cleanName(chunk);
    if (!name || !cents) continue;
    if (out.some((p) => norm(p.name) === norm(name))) continue;
    out.push({ name, priceCents: cents });
  }
  return out.slice(0, 30);
}

export function extractOwner(text: string): string | null {
  const m = text.match(/(?:sou\s+(?:a|o)|me\s+chamo|meu\s+nome\s+[eé])\s+(?:dona\s+|seu\s+|tia\s+)?([A-Za-zÀ-ú]{2,20})/i);
  return m ? capitalize(m[1].toLowerCase()) : null;
}

export function extractStoreName(text: string): string | null {
  const re = [
    /(?:(?:minha|a)\s+(?:loja|lojinha|empresa|marca|confeitaria|cozinha|doceria|padaria)|meu\s+(?:neg[oó]cio|ateli[eê]|empreendimento|com[eé]rcio))\s+(?:se\s+chama|chama|[eé]|:)\s*["“']?([^,.;!?\n"”']{2,40})/i,
    /(?:se\s+chama|chamad[ao])\s+["“']?([^,.;!?\n"”']{2,40})/i,
    /nome\s+da\s+loja\s+(?:[eé]|:)?\s*["“']?([^,.;!?\n"”']{2,40})/i,
  ];
  for (const r of re) {
    const m = text.match(r);
    if (m) {
      const cut = m[1].split(/\s+(?:e|onde|que|vendo|com|eu|aqui|no|na)\s+/i)[0].trim();
      if (cut.length >= 2) {
        return cut
          .split(" ")
          .map((w) => (w.length > 2 ? capitalize(w) : w))
          .join(" ");
      }
    }
  }
  return null;
}

export function detectCategory(text: string): string {
  const t = norm(text);
  if (/marmit|almoco|quentinha|prato feito|comida caseira/.test(t)) return "Marmitas";
  if (/brigadeir|bolo|doce|torta|brownie|cookie|pudim|trufa|confeit/.test(t)) return "Doces";
  if (/coxinha|salgad|pastel|empada|esfiha/.test(t)) return "Salgados";
  if (/artesan|croche|bijuteria|sabonete|vela/.test(t)) return "Artesanato";
  if (/\bpao\b|padaria|broa/.test(t)) return "Padaria";
  return "Pequeno comércio";
}

function defaultStoreName(category: string, owner: string | null): string {
  const who = owner ? ` da ${owner}` : "";
  switch (category) {
    case "Doces":
      return `Doces${who || " Caseiros"}`;
    case "Marmitas":
      return `Marmitas${who || " Caseiras"}`;
    case "Salgados":
      return `Salgados${who || " Caseiros"}`;
    default:
      return owner ? `Lojinha da ${owner}` : "Minha Lojinha";
  }
}

export function describeProduct(name: string): string {
  const c = detectCategory(name);
  const base: Record<string, string> = {
    Doces: "Feito artesanalmente, sob encomenda.",
    Marmitas: "Comida caseira, feita no dia.",
    Salgados: "Feito na hora, sequinho e caprichado.",
    Padaria: "Assado no dia.",
  };
  return base[c] ?? "Feito com carinho.";
}

/** Acha o produto do catálogo citado na frase (pelo nome inteiro ou pela palavra principal). */
export function findInCatalog(text: string, catalog: CatalogItem[]): CatalogItem | null {
  const t = norm(text);
  let best: CatalogItem | null = null;
  for (const p of catalog) {
    const n = norm(p.name);
    const head = (n.split(" ").filter((w) => w.length > 3)[0] ?? n).replace(/s$/, "");
    if (t.includes(n) || t.includes(head)) {
      if (!best || n.length > norm(best.name).length) best = p;
    }
  }
  return best;
}

function firstAmount(text: string): number | null {
  const m = text.match(
    new RegExp(String.raw`r\$\s*(${NUM})|(${NUM})\s*(?:reais|real|conto|pila)\b|\b(?:de|por|pra|para|valor)\s+(${NUM})(?![.,]?\d)${UNIT_GUARD}`, "i"),
  );
  if (!m) return null;
  return parseBRLToCents(m[1] ?? m[2] ?? m[3]);
}

function extractCustomer(text: string): string | null {
  const m = text.match(
    /\b(?:pra|para|da|do|pro)\s+(?:a\s+|o\s+|dona\s+|seu\s+)?([A-ZÀ-Ú][a-zà-ú]{1,20}(?:\s+[A-ZÀ-Ú][a-zà-ú]{1,20})?)/,
  );
  return m ? m[1] : null;
}

/** Cobrança a partir do catálogo: "cobra 2 brigadeiros e 1 bolo de pote da Joana". */
function chargeFromCatalog(text: string, catalog: CatalogItem[]): { cents: number; desc: string } | null {
  const t = norm(text);
  let cents = 0;
  const parts: string[] = [];
  for (const p of catalog) {
    const n = norm(p.name);
    const head = (n.split(" ").filter((w) => w.length > 3)[0] ?? n).replace(/s$/, "");
    const m = t.match(new RegExp(String.raw`(\d{1,3})\s+(?:x\s+)?(?:[a-z]+\s+){0,2}?${head}`));
    if (m) {
      const q = Number(m[1]);
      cents += q * p.priceCents;
      parts.push(`${q}x ${p.name}`);
    }
  }
  return cents > 0 ? { cents, desc: parts.join(", ") } : null;
}

export const HELP =
  'Posso: criar sua loja (me conte o que você vende e os preços), adicionar produtos, mudar preços, tirar um produto, gerar um Pix avulso ("cobra 25 reais da Joana") e dizer quanto você já recebeu.';

export function planWithRules(message: string, catalog: CatalogItem[] | null): AgentPlan {
  const text = message.trim();
  const t = norm(text);
  const actions: Action[] = [];

  // Ainda não existe loja: tudo que der para entender vira create_store.
  if (!catalog) {
    const products = extractProducts(text);
    const owner = extractOwner(text);
    const named = extractStoreName(text);
    if (products.length === 0 && !named) {
      return {
        reply:
          'Oi! Eu monto sua lojinha e o Pix em um minuto. Me conta: como chama seu negócio, o que você vende e quanto custa cada coisa? Ex.: "Sou a Maria, vendo brigadeiro a R$ 3, bolo de pote por R$ 12 e marmita fit 22 reais".',
        actions: [],
      };
    }
    const category = detectCategory(text);
    actions.push({
      type: "create_store",
      name: named ?? defaultStoreName(category, owner),
      ownerName: owner,
      category,
      description: null,
      products: products.map((p) => ({ ...p, description: describeProduct(p.name) })),
    });
    return { reply: "", actions };
  }

  if (/quanto (eu )?(ja )?(vendi|recebi|ganhei|faturei|entrou)|resumo|relatorio|minhas vendas|como (estao|tao) as vendas|saldo/.test(t)) {
    return { reply: "", actions: [{ type: "sales_summary" }] };
  }
  if (/\blink\b|endereco da (minha )?loja|onde (os clientes|o pessoal) compra/.test(t) && !/pix|cobr/.test(t)) {
    return { reply: "", actions: [{ type: "share_link" }] };
  }
  if (/\bcobr(a|ar|e|anca)\b|gera(r)? (um )?pix|\bpix de\b|manda(r)? (um )?pix|faz(er)? (um )?pix/.test(t)) {
    const amount = firstAmount(text);
    const fromCat = amount ? null : chargeFromCatalog(text, catalog);
    const cents = amount ?? fromCat?.cents ?? null;
    if (!cents || cents < MIN_PIX_CENTS) {
      return { reply: 'Qual o valor do Pix? Ex.: "gera um Pix de 25 reais pra Joana". O mínimo é R$ 1,00.', actions: [] };
    }
    actions.push({
      type: "create_charge",
      amountCents: cents,
      customerName: extractCustomer(text),
      description: fromCat?.desc ?? "Cobrança avulsa",
    });
    return { reply: "", actions };
  }
  const rename = text.match(
    /(?:muda|mudar|troca|trocar|altera|alterar)\s+o\s+nome\s+da\s+(?:minha\s+)?loja\s+(?:para|pra)\s+["“']?([^"”'\n.!?]{2,40})/i,
  );
  if (rename) return { reply: "", actions: [{ type: "update_store", name: rename[1].trim() }] };
  const zap = text.match(/whats\s?app[^\d]*(\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4})/i);
  if (zap) return { reply: "", actions: [{ type: "update_store", whatsapp: zap[1].replace(/\D/g, "") }] };

  const hit = findInCatalog(text, catalog);
  if (hit && /(remove|remover|tira|tirar|apaga|apagar|exclui|excluir|acabou|esgotou|nao (vendo|faco|tenho) mais)/.test(t)) {
    return { reply: "", actions: [{ type: "remove_product", name: hit.name }] };
  }
  const isUpdate = /(muda|mudar|altera|alterar|atualiza|atualizar|troca|trocar|reajusta|aumenta|aumentar|abaixa|baixa|diminui|deixa|agora|passa)/.test(t);
  if (hit && isUpdate) {
    const viaPara = text.match(new RegExp(String.raw`(?:para|pra)\s+(?:r\$\s*)?(${NUM})`, "i"));
    const cents = (viaPara ? parseBRLToCents(viaPara[1]) : null) ?? firstAmount(text);
    if (cents) return { reply: "", actions: [{ type: "update_product", name: hit.name, priceCents: cents }] };
  }

  const products = extractProducts(text);
  if (products.length) {
    const known = new Map(catalog.map((c) => [norm(c.name), c.name]));
    for (const p of products) {
      const existing = known.get(norm(p.name));
      if (existing) actions.push({ type: "update_product", name: existing, priceCents: p.priceCents });
    }
    const fresh = products.filter((p) => !known.has(norm(p.name)));
    if (fresh.length) {
      actions.push({ type: "add_products", products: fresh.map((p) => ({ ...p, description: describeProduct(p.name) })) });
    }
    return { reply: "", actions };
  }

  if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai|tudo bem)/.test(t)) return { reply: `Oi! ${HELP}`, actions: [] };
  return { reply: `Não entendi direitinho. ${HELP}`, actions: [] };
}
