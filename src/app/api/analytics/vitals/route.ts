import { NextResponse, type NextRequest } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { enforceRateLimit } from "@/server/rate-limit";

const metricSchema = z.object({
  id: z.string().max(200),
  name: z.string().max(80),
  value: z.number().finite().min(0).max(10_000_000),
  rating: z.string().max(20).optional(),
  navigationType: z.string().max(80).optional(),
  path: z.string().startsWith("/").max(500),
});

export async function POST(request: NextRequest) {
  if (!isAllowedRequestOrigin(request.headers.get("origin"), [request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), request.headers.get("host"), request.nextUrl.host], process.env.NODE_ENV === "production")) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 204 });
  const parsed = metricSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid metric" }, { status: 400 });
  try {
    await enforceRateLimit({ key: `vitals_${user.uid}`, limit: 100, windowMs: 60 * 60 * 1_000 });
  } catch {
    // Measurements are optional, so extra ones are dropped without failing the page.
    return new NextResponse(null, { status: 429 });
  }
  await getAdminDb().collection("analytics").add({ ...parsed.data, userId: user.uid, recordedAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1_000) });
  return new NextResponse(null, { status: 204 });
}
