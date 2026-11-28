import { describe, expect, it } from "vitest";
import { formatBRL, parseBRLToCents } from "@/lib/money";
import { buildBrCode, crc16, isValidBrCode } from "@/lib/payments/brcode";
import { slugify, toPlainAscii } from "@/lib/text";

describe("dinheiro", () => {
  it("entende valores escritos por gente", () => {
    expect(parseBRLToCents("3")).toBe(300);
    expect(parseBRLToCents("3,50")).toBe(350);
    expect(parseBRLToCents("R$ 12")).toBe(1200);
    expect(parseBRLToCents("1.250,00")).toBe(125000);
    expect(parseBRLToCents("12.5")).toBe(1250);
    expect(parseBRLToCents("abc")).toBeNull();
    expect(parseBRLToCents("0")).toBeNull();
  });
  it("formata em reais", () => {
    expect(formatBRL(350)).toBe("R$ 3,50");
    expect(formatBRL(125000)).toBe("R$ 1.250,00");
  });
});

describe("BR Code (modo simulado)", () => {
  it("CRC16-CCITT-FALSE confere com o vetor padrão", () => {
    expect(crc16("123456789")).toBe("29B1");
  });
  it("gera BR Code válido com valor e CRC", () => {
    const code = buildBrCode({
      pixKey: "123e4567-e12b-12d1-a456-426655440000",
      amountCents: 2550,
      merchantName: "Doces da Dona Maria",
      merchantCity: "São Paulo",
      txid: "SIM1001abc",
    });
    expect(code.startsWith("000201")).toBe(true);
    expect(code).toContain("5405" + "25.50");
    expect(code).toContain("5802BR");
    expect(isValidBrCode(code)).toBe(true);
    expect(isValidBrCode(code.replace("25.50", "99.50"))).toBe(false);
  });
});

describe("texto", () => {
  it("cria slug e descrição sem acento/emoji (exigência da AbacatePay)", () => {
    expect(slugify("Doces da Dona Maria!")).toBe("doces-da-dona-maria");
    expect(toPlainAscii("Pedido 1001 - Açaí da Lúcia 🍫")).toBe("Pedido 1001 - Acai da Lucia");
  });
});
