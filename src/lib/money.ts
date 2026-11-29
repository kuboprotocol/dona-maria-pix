/** Utilitários de dinheiro. Todo valor interno é inteiro em centavos (igual à API da Maria Pay). */

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/\u00a0/g, " ");
}

/**
 * Converte um valor escrito por uma pessoa ("3", "3,50", "R$ 12", "1.250,00", "12.5")
 * em centavos. Retorna null se não for um valor válido.
 */
export function parseBRLToCents(input: string): number | null {
  let s = input.trim().replace(/r\$\s*/i, "").replace(/\s+/g, "");
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+,\d{1,2}$/.test(s)) {
    s = s.replace(",", ".");
  } else if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return null;
  }
  const value = Number(s);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export const MIN_PIX_CENTS = 100; // mínimo do Pix na Maria Pay: R$ 1,00
export const MAX_PRICE_CENTS = 1_000_000; // R$ 10.000,00 — trava de segurança da demo
