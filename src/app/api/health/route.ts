import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ensureDemoStore, runtimeModes } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.query("SELECT 1");
    await ensureDemoStore();
    return NextResponse.json({ ok: true, ...runtimeModes() });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 503 });
  }
}
