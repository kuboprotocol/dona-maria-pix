import { NextResponse } from "next/server";
import { z } from "zod";
import { handleOwnerMessage } from "@/lib/agent";
import * as repo from "@/lib/repo";
import { canManage, clientIp, ensureDemoStore, ownerCookieName, rateLimit } from "@/lib/server";
import { publicOrder } from "@/lib/public";

export const dynamic = "force-dynamic";

const Body = z.object({
  message: z.string().trim().min(1).max(2000),
  slug: z.string().trim().max(60).optional().nullable(),
});

export async function POST(req: Request) {
  if (!rateLimit(`agent:${clientIp(req)}`, 25)) {
    return NextResponse.json({ error: "Muitas mensagens em pouco tempo. Espere um minutinho." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Mensagem inválida." }, { status: 422 });
  await ensureDemoStore();

  let store = null;
  if (parsed.data.slug) {
    store = await repo.getStoreBySlug(parsed.data.slug);
    if (!store) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404 });
    if (!(await canManage(store.slug))) return NextResponse.json({ error: "Só a dona da loja pode conversar aqui." }, { status: 403 });
  }

  try {
    const r = await handleOwnerMessage(parsed.data.message, store);
    const res = NextResponse.json({
      reply: r.reply,
      brain: r.brain,
      slug: r.store?.slug ?? null,
      createdStore: r.createdStore,
      executed: r.executed,
      charge: r.charge ? publicOrder(r.charge, r.store!) : null,
    });
    if (r.createdStore && r.store && r.ownerKey) {
      res.cookies.set(ownerCookieName(r.store.slug), r.ownerKey, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return res;
  } catch (err) {
    console.error("[api/agent]", err);
    return NextResponse.json({ error: "Tive um probleminha para fazer isso agora. Tente de novo em instantes." }, { status: 500 });
  }
}
