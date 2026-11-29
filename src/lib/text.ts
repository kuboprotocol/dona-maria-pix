import { randomBytes } from "node:crypto";

export function slugify(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "loja"
  );
}

/** Remove acentos e qualquer caractere fora do ASCII imprimível (a descrição da cobrança vai só em ASCII; o gateway pode recusar emoji). */
export function toPlainAscii(input: string, max = 140): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function newId(prefix: string, bytes = 9): string {
  return `${prefix}_${randomBytes(bytes).toString("base64url")}`;
}

export function capitalize(s: string): string {
  const t = s.trim();
  return t ? t[0].toLocaleUpperCase("pt-BR") + t.slice(1) : t;
}

const EMOJI_RULES: Array<[RegExp, string]> = [
  [/brigadeir|chocolat|trufa|bombom/i, "🍫"],
  [/bolo|torta|fatia/i, "🍰"],
  [/cookie|biscoit/i, "🍪"],
  [/pudim|doce de leite|beijinho|cocada|doce/i, "🍮"],
  [/marmit|almo[cç]o|prato|feijoada|executivo|quentinha/i, "🍱"],
  [/coxinha|salgad|pastel|empada|esfiha|kibe|quibe/i, "🥟"],
  [/p[aã]o|broa/i, "🍞"],
  [/caf[eé]/i, "☕"],
  [/suco|refri|bebida|[aá]gua|limonada/i, "🥤"],
  [/pizza/i, "🍕"],
  [/hamb[uú]rguer|lanche|sandu/i, "🍔"],
  [/a[cç]a[ií]/i, "🫐"],
  [/sorvete|picol[eé]|geladinho|sacol[eé]/i, "🍦"],
  [/flor|buqu[eê]/i, "💐"],
  [/sabonete|vela|artesan/i, "🧴"],
];

export function emojiFor(name: string): string {
  for (const [re, e] of EMOJI_RULES) if (re.test(name)) return e;
  return "🛍️";
}
