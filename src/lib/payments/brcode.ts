/**
 * Gerador de BR Code (padrão EMV® QRCPS do Banco Central) usado SÓ no modo simulado.
 * Em modo real o BR Code vem pronto da AbacatePay (campo `brCode`).
 */

function tlv(id: string, value: string): string {
  return id + value.length.toString().padStart(2, "0") + value;
}

/** CRC16-CCITT-FALSE (polinômio 0x1021, valor inicial 0xFFFF), exigido no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const clean = (s: string, max: number) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, max)
    .trim() || "LOJA";

export interface BrCodeInput {
  pixKey: string;
  amountCents: number;
  merchantName: string;
  merchantCity: string;
  txid: string;
  info?: string;
}

export function buildBrCode(i: BrCodeInput): string {
  const mai = tlv("00", "br.gov.bcb.pix") + tlv("01", i.pixKey) + (i.info ? tlv("02", i.info.slice(0, 40)) : "");
  const txid = i.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const payload =
    tlv("00", "01") +
    tlv("26", mai) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", (i.amountCents / 100).toFixed(2)) +
    tlv("58", "BR") +
    tlv("59", clean(i.merchantName, 25)) +
    tlv("60", clean(i.merchantCity, 15)) +
    tlv("62", tlv("05", txid)) +
    "6304";
  return payload + crc16(payload);
}

/** Confere o CRC de um BR Code (usado nos testes e para validar o que a API devolve). */
export function isValidBrCode(code: string): boolean {
  if (code.length < 8 || !code.startsWith("000201")) return false;
  const body = code.slice(0, -4);
  return body.endsWith("6304") && crc16(body) === code.slice(-4).toUpperCase();
}
