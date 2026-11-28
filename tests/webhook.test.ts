import { describe, expect, it } from "vitest";
import { signBody, verifyWebhook, parseEvent } from "@/lib/payments/webhook";

const SECRET = "s".repeat(40);
const body = JSON.stringify({ id: "log_1", event: "transparent.completed", data: { transparent: { id: "pix_char_1", amount: 500, status: "PAID" } } });

describe("verificação do webhook AbacatePay", () => {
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
});
