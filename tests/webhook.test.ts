import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { MARIAPAY_PUBLIC_HMAC_KEY, chargeOf, signBody, verifyWebhook, parseEvent } from "@/lib/payments/webhook";

const SECRET = "s".repeat(40);
const body = JSON.stringify({ id: "log_1", event: "transparent.completed", data: { transparent: { id: "pix_char_1", amount: 500, status: "PAID" } } });

describe("verificação do webhook Maria Pay", () => {
  it("aceita secret + assinatura HMAC corretos", () => {
    expect(verifyWebhook({ rawBody: body, expectedSecret: SECRET, receivedSecret: SECRET, signature: signBody(body) })).toEqual({ ok: true });
  });
  it("recusa secret errado (401)", () => {
    const r = verifyWebhook({ rawBody: body, expectedSecret: SECRET, receivedSecret: "x".repeat(40), signature: signBody(body) });
    expect(r).toMatchObject({ ok: false, status: 401 });
  });
  it("recusa corpo adulterado (assinatura não bate)", () => {
    const r = verifyWebhook({ rawBody: body.replace("500", "50000"), expectedSecret: SECRET, receivedSecret: SECRET, signature: signBody(body) });
    expect(r).toMatchObject({ ok: false, status: 401, reason: "assinatura inválida" });
  });
  it("sem secret configurado responde 503", () => {
    expect(verifyWebhook({ rawBody: body, expectedSecret: undefined, receivedSecret: SECRET, signature: signBody(body) })).toMatchObject({ status: 503 });
  });
  it("parseia o evento", () => {
    expect(parseEvent(body)?.event).toBe("transparent.completed");
    expect(parseEvent("não é json")).toBeNull();
  });
  it("usa a chave pública publicada pela Maria Pay (base64 de HMAC-SHA256)", () => {
    const expected = crypto.createHmac("sha256", MARIAPAY_PUBLIC_HMAC_KEY).update(body).digest("base64");
    expect(signBody(body)).toBe(expected);
  });
  it("recusa assinatura feita com outra chave (ex.: a do provedor antigo)", () => {
    const other = crypto.createHmac("sha256", "outra-chave").update(body).digest("base64");
    expect(verifyWebhook({ rawBody: body, expectedSecret: SECRET, receivedSecret: SECRET, signature: other })).toMatchObject({ ok: false, status: 401 });
  });
  it("lê a cobrança do evento v2 (transparent.*) e do v1 (charge.paid, usado no boleto)", () => {
    expect(chargeOf(parseEvent(body)!)?.id).toBe("pix_char_1");
    const v1 = parseEvent(JSON.stringify({ id: "log_2", event: "charge.paid", data: { id: "bole_1", kind: "boleto", amount: 900, status: "PAID", metadata: { orderId: "ped_1" } } }))!;
    expect(chargeOf(v1)).toMatchObject({ id: "bole_1", amount: 900, metadata: { orderId: "ped_1" } });
    expect(chargeOf(parseEvent(JSON.stringify({ id: "log_3", event: "x", data: {} }))!)).toBeNull();
  });
});
