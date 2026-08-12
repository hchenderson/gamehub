import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    await getAdminDb().collection("system").doc("health").get();
    return NextResponse.json({ ok: true, status: "ok", dependency: "firestore", latencyMs: Date.now() - startedAt }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, status: "degraded", dependency: "firestore" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
