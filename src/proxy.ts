import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth-constants";

export function proxy(request: NextRequest) {
  // Route handlers own their authentication contract and must return machine-readable
  // status codes rather than browser redirects (for example, scheduler JSON 401s).
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();

  const isPublic = request.nextUrl.pathname === "/login" || request.nextUrl.pathname === "/api/auth/session" || request.nextUrl.pathname === "/api/health" || request.nextUrl.pathname === "/firebase-messaging-sw.js";
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (!isPublic && !hasSession) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|icon-192.png|icon-512.png|icon-maskable-512.png|manifest.json).*)"],
};
